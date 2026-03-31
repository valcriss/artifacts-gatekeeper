export interface JobSchedulerPort {
  enqueue(name: string, payload: Record<string, unknown>): Promise<void>;
}
