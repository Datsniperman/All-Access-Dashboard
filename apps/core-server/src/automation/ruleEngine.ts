import type Database from 'better-sqlite3';
import type {
  AutomationActionType,
  AutomationRule,
  AutomationTriggerType,
} from '@all-access/protocol';
import type { OscEngine } from './oscEngine.js';
import type { AudioBridge } from '../audio/audioBridge.js';
import type { ShowControlHub } from '../integrations/showControlHub.js';

interface RuleRow {
  id: string;
  name: string;
  enabled: number;
  trigger_type: string;
  trigger_match: string;
  action_type: string;
  action_config_json: string;
  last_fired_at: number | null;
}

export class RuleEngine {
  constructor(
    private readonly db: Database.Database,
    private readonly osc: OscEngine,
    private readonly audio: AudioBridge,
    private readonly showControl: ShowControlHub,
  ) {}

  listRules(): AutomationRule[] {
    const rows = this.db.prepare('SELECT * FROM automation_rules').all() as RuleRow[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      enabled: r.enabled === 1,
      triggerType: r.trigger_type as AutomationTriggerType,
      triggerMatch: r.trigger_match,
      actionType: r.action_type as AutomationActionType,
      actionConfig: JSON.parse(r.action_config_json) as Record<string, unknown>,
      lastFiredAt: r.last_fired_at,
    }));
  }

  upsertRule(rule: AutomationRule): AutomationRule[] {
    this.db
      .prepare(
        `INSERT INTO automation_rules (
          id, name, enabled, trigger_type, trigger_match, action_type, action_config_json, last_fired_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          enabled = excluded.enabled,
          trigger_type = excluded.trigger_type,
          trigger_match = excluded.trigger_match,
          action_type = excluded.action_type,
          action_config_json = excluded.action_config_json`,
      )
      .run(
        rule.id,
        rule.name,
        rule.enabled ? 1 : 0,
        rule.triggerType,
        rule.triggerMatch,
        rule.actionType,
        JSON.stringify(rule.actionConfig),
        rule.lastFiredAt,
      );
    return this.listRules();
  }

  deleteRule(id: string): AutomationRule[] {
    this.db.prepare('DELETE FROM automation_rules WHERE id = ?').run(id);
    return this.listRules();
  }

  async evaluateTrigger(
    triggerType: AutomationTriggerType,
    value: string,
  ): Promise<AutomationRule[]> {
    const rules = this.listRules().filter(
      (r) =>
        r.enabled &&
        r.triggerType === triggerType &&
        (r.triggerMatch === '*' ||
          value.toLowerCase().includes(r.triggerMatch.toLowerCase())),
    );

    const fired: AutomationRule[] = [];
    for (const rule of rules) {
      await this.executeAction(rule);
      const now = Date.now();
      this.db
        .prepare('UPDATE automation_rules SET last_fired_at = ? WHERE id = ?')
        .run(now, rule.id);
      fired.push({ ...rule, lastFiredAt: now });
    }
    return fired;
  }

  private async executeAction(rule: AutomationRule): Promise<void> {
    const cfg = rule.actionConfig;
    switch (rule.actionType) {
      case 'osc.send': {
        const host = String(cfg.host ?? '127.0.0.1');
        const port = Number(cfg.port ?? 9000);
        const address = String(cfg.address ?? '/all-access/cue');
        const args = Array.isArray(cfg.args) ? (cfg.args as Array<string | number>) : [];
        await this.osc.send(host, port, address, args);
        break;
      }
      case 'midi.send': {
        const portMatch = String(cfg.portMatch ?? '');
        const bytes = Array.isArray(cfg.bytes)
          ? (cfg.bytes as number[])
          : [0x90, 60, 127];
        this.audio.sendMidi(portMatch, bytes);
        break;
      }
      case 'companion.press': {
        await this.showControl.pressCompanionButton(
          Number(cfg.page ?? 1),
          Number(cfg.row ?? 0),
          Number(cfg.col ?? 0),
        );
        break;
      }
      case 'obs.scene': {
        if (typeof cfg.sceneName === 'string') {
          this.showControl.setObsScene(cfg.sceneName);
        }
        break;
      }
      case 'vmix.cut': {
        await this.showControl.triggerVmix('cut', Number(cfg.input ?? 1));
        break;
      }
      case 'qsys.set_control': {
        await this.showControl.setQsysControl(
          String(cfg.name ?? 'House_Master_Gain'),
          Number(cfg.value ?? 0.8),
        );
        break;
      }
      case 'timer.command':
        break;
    }
  }
}
