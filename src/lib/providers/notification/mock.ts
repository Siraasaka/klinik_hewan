import type {
  DocumentPayload,
  NotificationProvider,
  SendResult,
} from "../types";

export type MockMessage = {
  id: string;
  to: string;
  kind: "text" | "template" | "document";
  body: string;
  templateKey?: string;
  document?: DocumentPayload;
  at: string;
};

export class MockNotificationProvider implements NotificationProvider {
  readonly id = "mock" as const;
  private readonly messages: MockMessage[] = [];
  private seq = 0;

  async sendText(to: string, body: string): Promise<SendResult> {
    return this.record({ to, kind: "text", body });
  }

  async sendTemplate(
    to: string,
    templateKey: string,
    vars: Record<string, string>,
  ): Promise<SendResult> {
    (void vars);
    return this.record({ to, kind: "template", body: templateKey, templateKey });
  }

  async sendDocument(to: string, doc: DocumentPayload): Promise<SendResult> {
    return this.record({
      to,
      kind: "document",
      body: doc.caption ?? doc.filename,
      document: doc,
    });
  }

  async getStatus(providerMessageId: string) {
    void providerMessageId;
    return "sent" as const;
  }

  sentMessages(): readonly MockMessage[] {
    return this.messages;
  }

  private record(
    msg: Omit<MockMessage, "id" | "at">,
  ): SendResult {
    this.seq += 1;
    const id = `mock_${this.seq}`;
    this.messages.push({ ...msg, id, at: new Date().toISOString() });
    return { providerMessageId: id, status: "sent" };
  }
}

export const mockNotificationProvider = new MockNotificationProvider();
