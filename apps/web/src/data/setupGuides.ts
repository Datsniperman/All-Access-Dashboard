import type { IntegrationConfigRecord } from '@all-access/protocol';

export interface IntegrationFieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'password' | 'boolean';
  placeholder?: string;
}

export interface IntegrationGuide {
  provider: IntegrationConfigRecord['provider'];
  title: string;
  category: 'show' | 'audio' | 'broadcast';
  summary: string;
  steps: string[];
  fields: IntegrationFieldDef[];
}

export const INTEGRATION_GUIDES: IntegrationGuide[] = [
  {
    provider: 'pco',
    title: 'Planning Center Online (Services)',
    category: 'show',
    summary: 'Sync Run of Show, item lengths, song keys, BPM, arrangements, and stage team roster.',
    steps: [
      'Log into api.planningcenteronline.com/oauth/applications as an Administrator.',
      'Under "Personal Access Tokens", click "New Personal Access Token".',
      'Copy your Application ID and Secret into the fields below.',
      'Open any plan in Planning Center Services: the URL shows .../service_types/<ServiceTypeID>/plans/<PlanID>.',
      'Click Test Connection, then use "Sync PCO Plan" in the Run of Show widget.',
    ],
    fields: [
      { key: 'appId', label: 'Application ID', type: 'text', placeholder: 'e.g. a1b2c3d4...' },
      { key: 'secret', label: 'Personal Access Secret', type: 'password', placeholder: 'pco_pat_...' },
      { key: 'serviceTypeId', label: 'Default Service Type ID (Optional)', type: 'text', placeholder: 'Auto-loaded in Plan Selector' },
      { key: 'autoPullWeekly', label: 'Auto-pull upcoming weekly plan on startup', type: 'boolean' },
    ],
  },
  {
    provider: 'propresenter',
    title: 'ProPresenter 7 (Network API)',
    category: 'show',
    summary: 'Mirror Current/Next slides and auto-advance Show Timers when ProPresenter cues change.',
    steps: [
      'Open ProPresenter 7 -> Settings (or Preferences) -> Network.',
      'Check "Enable Network" and note the Port (default is 1025, or 50001 on some setups).',
      'Enter the IP address of the ProPresenter Mac/PC (use 127.0.0.1 if on this same Windows PC).',
      'Name your ProPresenter playlist cues to match your PCO Cue field (e.g., 02_Praise_A) for hands-free Auto-Tracking.',
    ],
    fields: [
      { key: 'host', label: 'ProPresenter IP / Host', type: 'text', placeholder: '127.0.0.1' },
      { key: 'port', label: 'Network API Port', type: 'number', placeholder: '1025' },
      { key: 'autoTrack', label: 'Enable Hands-Free Timer Auto-Tracking', type: 'boolean' },
    ],
  },
  {
    provider: 'obs',
    title: 'OBS Studio (obs-websocket v5)',
    category: 'show',
    summary: 'Monitor stream/record tally, switch scenes automatically on cues, and track dropped frames.',
    steps: [
      'In OBS Studio (v28+), open Tools -> WebSocket Server Settings.',
      'Check "Enable WebSocket Server". Default port is 4455.',
      'Copy the Server Password (or leave blank if Authentication is disabled).',
      'Click Test Connection to verify OBS responds on port 4455.',
    ],
    fields: [
      { key: 'host', label: 'OBS Host IP', type: 'text', placeholder: '127.0.0.1' },
      { key: 'port', label: 'WebSocket Port', type: 'number', placeholder: '4455' },
      { key: 'password', label: 'WebSocket Password', type: 'password', placeholder: 'Optional' },
    ],
  },
  {
    provider: 'vmix',
    title: 'vMix (HTTP / XML API)',
    category: 'show',
    summary: 'Read Program/Preview input tallies, recording/streaming status, and trigger Cuts.',
    steps: [
      'Open vMix -> Settings -> Web Controller.',
      'Check "Enable Web Controller" and confirm the HTTP port (default 8088).',
      'Enter the vMix PC IP address and click Test Connection.',
    ],
    fields: [
      { key: 'host', label: 'vMix Host IP', type: 'text', placeholder: '127.0.0.1' },
      { key: 'port', label: 'Web Controller Port', type: 'number', placeholder: '8088' },
    ],
  },
  {
    provider: 'companion',
    title: 'Bitfocus Companion (Stream Deck)',
    category: 'show',
    summary: 'Press Stream Deck buttons from dashboard rules, or trigger dashboard timers from Stream Decks.',
    steps: [
      'Open Bitfocus Companion Admin GUI (usually http://127.0.0.1:8000).',
      'To let Stream Decks control this dashboard: add an HTTP POST button in Companion pointing to http://<THIS-PC-IP>:4740/api/companion/trigger with body {"roomId":"main-auditorium","action":{"action":"next_item"}}.',
      'Enter Companion Host & Port below so All Access rules can press Companion buttons.',
    ],
    fields: [
      { key: 'host', label: 'Companion Host IP', type: 'text', placeholder: '127.0.0.1' },
      { key: 'port', label: 'Companion HTTP Port', type: 'number', placeholder: '8000' },
    ],
  },
  {
    provider: 'qsys',
    title: 'Q-SYS Core (QRC JSON-RPC)',
    category: 'audio',
    summary: 'Control Named Controls (house gains, mutes, snapshots) directly over QRC TCP port 1710.',
    steps: [
      'In Q-SYS Designer, expose the Controls you want via "Named Controls".',
      'Ensure Q-SYS Core Manager -> Network Services allows QRC (TCP port 1710).',
      'Enter the Q-SYS Core IP address and click Test Connection.',
    ],
    fields: [
      { key: 'host', label: 'Q-SYS Core IP', type: 'text', placeholder: '192.168.1.50' },
      { key: 'port', label: 'QRC TCP Port', type: 'number', placeholder: '1710' },
    ],
  },
  {
    provider: 'diy_dsp',
    title: 'DIY DSP / Generic Control Adapter',
    category: 'audio',
    summary: 'For venues without Q-SYS: send HTTP, UDP, or TCP commands to any mixer, matrix, or relay.',
    steps: [
      'Select your target device protocol (HTTP POST, raw UDP, or raw TCP).',
      'Enter the device IP, port, and command payload string.',
    ],
    fields: [
      { key: 'protocol', label: 'Protocol (http / udp / tcp)', type: 'text', placeholder: 'http' },
      { key: 'host', label: 'Target Host IP', type: 'text', placeholder: '127.0.0.1' },
      { key: 'port', label: 'Target Port', type: 'number', placeholder: '8080' },
      { key: 'payload', label: 'Path or Raw Command', type: 'text', placeholder: '/cue' },
    ],
  },
  {
    provider: 'osc',
    title: 'OSC & Lighting / Console Bridge',
    category: 'show',
    summary: 'Send & receive Open Sound Control UDP packets (X32/M32, Wing, GrandMA, Ableton, QLab).',
    steps: [
      'All Access listens for inbound OSC packets on UDP port 9001 by default.',
      'Set Target Host & Target Port to your lighting console or audio desk (e.g., X32 port 10023, QLab 53000).',
      'Use the Automation Rules tab to map item transitions or timer alerts to OSC addresses.',
    ],
    fields: [
      { key: 'listenPort', label: 'Inbound OSC Listen Port (UDP)', type: 'number', placeholder: '9001' },
      { key: 'targetHost', label: 'Outbound OSC Target IP', type: 'text', placeholder: '127.0.0.1' },
      { key: 'targetPort', label: 'Outbound OSC Target Port', type: 'number', placeholder: '9000' },
    ],
  },
  {
    provider: 'smaart',
    title: 'Rational Acoustics Smaart API',
    category: 'audio',
    summary: 'Pull calibrated SPL, Leq, and acoustic measurements from an active Smaart v8/v9 host.',
    steps: [
      'In Smaart, open Options -> API and enable the WebSocket / HTTP API (default port 26000).',
      'Enter the Smaart PC IP address and click Test Connection.',
    ],
    fields: [
      { key: 'host', label: 'Smaart Host IP', type: 'text', placeholder: '127.0.0.1' },
      { key: 'port', label: 'Smaart API Port', type: 'number', placeholder: '26000' },
    ],
  },
  {
    provider: 'shure',
    title: 'Shure Wireless (Axient / ULX-D / QLX-D)',
    category: 'audio',
    summary: 'Monitor battery life, RF dBm, audio peak, and channel names over Shure TPCI (TCP 2202).',
    steps: [
      'Connect your Shure receiver to the Production LAN.',
      'Confirm its IP address on the receiver front panel or in Shure Wireless Workbench.',
      'TPCI runs on TCP port 2202 with no password required.',
    ],
    fields: [
      { key: 'host', label: 'Receiver IP Address', type: 'text', placeholder: '192.168.1.101' },
      { key: 'port', label: 'TPCI Port', type: 'number', placeholder: '2202' },
    ],
  },
  {
    provider: 'sennheiser',
    title: 'Sennheiser Wireless (EW-DX / Digital 6000)',
    category: 'audio',
    summary: 'Monitor Sennheiser SSC wireless receivers over the LAN.',
    steps: [
      'Ensure Sennheiser Sound Control (SSC) is enabled on your receiver network port.',
      'Enter the receiver IP address and SSC port (default 45).',
    ],
    fields: [
      { key: 'host', label: 'Receiver IP Address', type: 'text', placeholder: '192.168.1.102' },
      { key: 'port', label: 'SSC Port', type: 'number', placeholder: '45' },
    ],
  },
  {
    provider: 'youtube',
    title: 'YouTube Live Metrics',
    category: 'broadcast',
    summary: 'Display live concurrent viewer count & stream health and correlate with service timeline.',
    steps: [
      'Create a YouTube Data API v3 Key in Google Cloud Console.',
      'Paste the API Key and your scheduled/live Video ID (the v=... value in the watch URL).',
    ],
    fields: [
      { key: 'apiKey', label: 'YouTube Data API v3 Key', type: 'password', placeholder: 'AIzaSy...' },
      { key: 'videoId', label: 'Live Video ID', type: 'text', placeholder: 'dQw4w9WgXcQ' },
    ],
  },
  {
    provider: 'facebook',
    title: 'Facebook Live Metrics',
    category: 'broadcast',
    summary: 'Track live Facebook concurrent views alongside YouTube in Broadcast & Analytics views.',
    steps: [
      'Generate a Page Access Token with read_insights/pages_read_engagement in Meta Graph Explorer.',
      'Paste the Token and the Live Video ID.',
    ],
    fields: [
      { key: 'accessToken', label: 'Graph API Access Token', type: 'password', placeholder: 'EAAG...' },
      { key: 'videoId', label: 'Live Video ID', type: 'text', placeholder: '1015...' },
    ],
  },
  {
    provider: 'resi',
    title: 'Resi Encoder & Stream Health',
    category: 'broadcast',
    summary: 'Monitor Resi encoder status, bitrate, buffer health, and A/V sync.',
    steps: [
      'Locate your Encoder ID in Resi Studio -> Encoders.',
      'Enter your Resi API Key and Encoder ID below.',
    ],
    fields: [
      { key: 'encoderId', label: 'Resi Encoder ID', type: 'text', placeholder: 'enc_...' },
      { key: 'apiKey', label: 'Resi API Key', type: 'password', placeholder: 'resi_...' },
    ],
  },
  {
    provider: 'prodcom',
    title: 'ProdCom & Local Intercom STT',
    category: 'broadcast',
    summary: 'Stream real-time headset chatter transcripts from ProdCom or local ASIO intercom channels.',
    steps: [
      'Enter your ProdCom WebSocket bridge URL (or route your intercom into Audio Channel 4 in Audio Settings).',
    ],
    fields: [
      { key: 'wsUrl', label: 'ProdCom WebSocket URL', type: 'text', placeholder: 'ws://127.0.0.1:8090' },
    ],
  },
  {
    provider: 'ndi',
    title: 'Windows NDI Discovery',
    category: 'broadcast',
    summary: 'Configure NDI discovery groups and default confidence/program feed names.',
    steps: [
      'Install NDI Tools on this Windows PC and ensure your switchers/cameras share the same Discovery Group (default: Public).',
    ],
    fields: [
      { key: 'discoveryGroups', label: 'NDI Discovery Groups', type: 'text', placeholder: 'Public' },
      { key: 'defaultSource', label: 'Default NDI Source', type: 'text', placeholder: 'PGM-OUT' },
    ],
  },
];
