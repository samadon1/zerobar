import type { CloudIncidentBrief, TriageBeacon } from '../types/mesh';

export type MeshSyncMessage =
  | { type: 'BEACON_CREATED'; roomId: string; beacon: TriageBeacon }
  | { type: 'BRIEF_UPDATED'; roomId: string; brief: CloudIncidentBrief }
  | { type: 'PING_MOBILE_JOIN'; roomId: string; callsign: string; nodeId: string };

const CHANNEL_NAME = 'zerobar-mesh-v1';

/** What a beacon carries in place of the raw report once it leaves its origin device. */
export const RAW_INPUT_WIRE_PLACEHOLDER = '[REDACTED_AT_ORIGIN_NODE]';

/**
 * The privacy boundary for every mesh transport. A beacon keeps the citizen's
 * raw report in `rawInputLocalOnly` on the device that wrote it, and that field
 * must never ride out over WebRTC, BroadcastChannel or anything else. Applied
 * on send, and again on receive so a modified peer cannot hand us raw text.
 */
export function sanitizeForWire(msg: MeshSyncMessage): MeshSyncMessage {
  if (msg.type !== 'BEACON_CREATED') return msg;
  if (msg.beacon.rawInputLocalOnly === RAW_INPUT_WIRE_PLACEHOLDER) return msg;
  return {
    ...msg,
    beacon: { ...msg.beacon, rawInputLocalOnly: RAW_INPUT_WIRE_PLACEHOLDER },
  };
}

/**
 * Local zero-latency BroadcastChannel bus for multi-tab / same-device testing,
 * paired with Firestore real-time sync in firebase.ts for cross-device mobile QR pairing.
 */
export class LocalMeshBus {
  private channel: BroadcastChannel | null = null;

  constructor(private onMessage: (msg: MeshSyncMessage) => void) {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<MeshSyncMessage>) => {
        if (event.data) {
          this.onMessage(sanitizeForWire(event.data));
        }
      };
    }
  }

  publish(msg: MeshSyncMessage) {
    try {
      this.channel?.postMessage(sanitizeForWire(msg));
    } catch {
      // Ignore if channel closed
    }
  }

  close() {
    this.channel?.close();
  }
}
