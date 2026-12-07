export interface JobPayload<T = Record<string, unknown>> {
  name: string;
  data: T;
  jobId?: string;
  delayMs?: number;
  attempts?: number;
}

export type JobHandler<T = Record<string, unknown>> = (data: T) => Promise<void>;

export interface IJobQueue {
  enqueue<T>(payload: JobPayload<T>): Promise<string>;
  registerHandler<T>(jobName: string, handler: JobHandler<T>): void;
  close(): Promise<void>;
}
