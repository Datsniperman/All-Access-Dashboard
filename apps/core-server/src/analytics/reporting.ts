import type Database from 'better-sqlite3';
import type { PostServiceReport, Room, ServiceItem } from '@all-access/protocol';

interface LogRow {
  service_item_id: string | null;
  ts_ms: number;
  metric_type: string;
  value_num: number;
}

export class AnalyticsReporting {
  constructor(private readonly db: Database.Database) {}

  logMetric(
    roomId: string,
    serviceItemId: string | null,
    metricType: string,
    valueNum: number,
    tsMs: number = Date.now(),
    metaJson: string | null = null,
  ): void {
    this.db
      .prepare(
        `INSERT INTO telemetry_logs (room_id, service_item_id, ts_ms, metric_type, value_num, meta_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(roomId, serviceItemId, tsMs, metricType, valueNum, metaJson);
  }

  buildPostServiceReport(room: Room, items: ServiceItem[]): PostServiceReport {
    const splRows = this.db
      .prepare(
        `SELECT service_item_id, ts_ms, metric_type, value_num
         FROM telemetry_logs
         WHERE room_id = ? AND metric_type = 'spl_dba'
         ORDER BY ts_ms ASC
         LIMIT 1500`,
      )
      .all(room.id) as LogRow[];

    const ytRows = this.db
      .prepare(
        `SELECT service_item_id, ts_ms, metric_type, value_num
         FROM telemetry_logs
         WHERE room_id = ? AND metric_type IN ('viewer_yt', 'viewer_fb')
         ORDER BY ts_ms ASC
         LIMIT 1500`,
      )
      .all(room.id) as LogRow[];

    const splByItem = new Map<string, number[]>();
    for (const r of splRows) {
      if (!r.service_item_id) continue;
      const arr = splByItem.get(r.service_item_id) ?? [];
      arr.push(r.value_num);
      splByItem.set(r.service_item_id, arr);
    }

    let totalPlannedSec = 0;
    let totalActualSec = 0;

    const itemBreakdown = items.map((item) => {
      const plannedSec = item.plannedDurationSec;
      const actualSec = item.actualDurationSec ?? plannedSec;
      totalPlannedSec += plannedSec;
      totalActualSec += actualSec;

      const readings = splByItem.get(item.id) ?? [];
      const avgSplDba =
        readings.length > 0
          ? Number((readings.reduce((a, b) => a + b, 0) / readings.length).toFixed(1))
          : null;
      const peakSplDba =
        readings.length > 0 ? Number(Math.max(...readings).toFixed(1)) : null;

      return {
        id: item.id,
        title: item.title,
        itemType: item.itemType,
        plannedSec,
        actualSec,
        deltaSec: actualSec - plannedSec,
        avgSplDba,
        peakSplDba,
      };
    });

    // Pair YouTube and Facebook viewer series by timestamp bucket
    const viewerByTs = new Map<number, { tsMs: number; youtube: number; facebook: number }>();
    for (const r of ytRows) {
      const bucket = Math.round(r.ts_ms / 1000) * 1000;
      const entry = viewerByTs.get(bucket) ?? { tsMs: bucket, youtube: 0, facebook: 0 };
      if (r.metric_type === 'viewer_yt') entry.youtube = r.value_num;
      if (r.metric_type === 'viewer_fb') entry.facebook = r.value_num;
      viewerByTs.set(bucket, entry);
    }

    return {
      generatedAtMs: Date.now(),
      roomId: room.id,
      roomName: room.name,
      totalPlannedSec,
      totalActualSec,
      netDriftSec: totalActualSec - totalPlannedSec,
      itemBreakdown,
      splSeries: splRows.map((r) => ({
        tsMs: r.ts_ms,
        value: r.value_num,
        serviceItemId: r.service_item_id,
      })),
      viewerSeries: Array.from(viewerByTs.values()).sort((a, b) => a.tsMs - b.tsMs),
    };
  }

  exportReportCsv(report: PostServiceReport): string {
    const header = [
      'Room',
      'Item Title',
      'Type',
      'Planned (s)',
      'Actual (s)',
      'Delta (s)',
      'Avg SPL (dBA)',
      'Peak SPL (dBA)',
    ].join(',');

    const lines = report.itemBreakdown.map((row) =>
      [
        JSON.stringify(report.roomName),
        JSON.stringify(row.title),
        row.itemType,
        row.plannedSec,
        row.actualSec,
        row.deltaSec,
        row.avgSplDba ?? '',
        row.peakSplDba ?? '',
      ].join(','),
    );

    return [header, ...lines].join('\n');
  }
}
