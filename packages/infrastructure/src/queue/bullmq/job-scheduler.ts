import { Queue } from "bullmq";
import type { JobSchedulerPort } from "@gatekeeper/application";

export class JobScheduler implements JobSchedulerPort {
  private readonly queue: Queue;

  constructor(redisUrl: string) {
    this.queue = new Queue("gatekeeper-jobs", { connection: { url: redisUrl } });
  }

  async enqueue(name: string, payload: Record<string, unknown>) {
    await this.queue.add(name, payload, { removeOnComplete: true });
  }
}
