import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../environments/environment';
import { TaskItem } from './task-item.model';

@Injectable({ providedIn: 'root' })
export class TaskStorageService {
  private readonly localKey = 'task-calendar-app.tasks';
  private readonly client: SupabaseClient | null;

  constructor() {
    const url = environment.supabaseUrl?.trim();
    const key = environment.supabaseAnonKey?.trim();
    const configured =
      url &&
      key &&
      !url.includes('YOUR_PROJECT_REF') &&
      !key.includes('YOUR_SUPABASE_ANON');
    this.client = configured ? createClient(url, key) : null;
  }

  get usesSharedStorage(): boolean {
    return this.client !== null;
  }

  /** Subscribe to cloud changes from other browsers; returns an unsubscribe function. */
  subscribeToRemoteChanges(onChange: () => void): () => void {
    if (!this.client) {
      return () => undefined;
    }

    const channel = this.client
      .channel('tasks-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => onChange())
      .subscribe();

    return () => {
      void this.client?.removeChannel(channel);
    };
  }

  async loadTasks(): Promise<TaskItem[]> {
    if (!this.client) {
      return this.loadFromLocal();
    }

    const { data: rows, error } = await this.client.from('tasks').select('*').order('date');
    if (error) {
      throw new Error(error.message);
    }

    let tasks = this.normalizeRows(rows);

    if (tasks.length === 0) {
      const localFallback = this.loadFromLocal();
      if (localFallback.length > 0) {
        await this.replaceAllRemote(localFallback);
        this.clearLocal();
        tasks = localFallback;
      }
    }

    return tasks;
  }

  saveLocalTasks(tasks: TaskItem[]): void {
    if (this.client) {
      return;
    }
    this.saveLocalSnapshot(tasks);
  }

  async persistInsert(task: TaskItem): Promise<void> {
    if (!this.client) {
      return;
    }

    const { error } = await this.client.from('tasks').insert(this.toRow(task));
    if (error) {
      throw new Error(error.message);
    }
  }

  async persistUpdate(task: TaskItem): Promise<void> {
    if (!this.client) {
      return;
    }

    const { error } = await this.client
      .from('tasks')
      .update({
        title: task.title,
        date: task.date,
        done: task.done,
        tags: task.tags
      })
      .eq('id', task.id);
    if (error) {
      throw new Error(error.message);
    }
  }

  async persistDelete(id: number): Promise<void> {
    if (!this.client) {
      return;
    }

    const { error } = await this.client.from('tasks').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
  }

  private normalizeRows(rows: unknown): TaskItem[] {
    if (!Array.isArray(rows)) {
      return [];
    }
    return rows
      .map((row) => this.parseRow(row))
      .filter((t): t is TaskItem => t !== null);
  }

  private parseRow(row: unknown): TaskItem | null {
    if (!row || typeof row !== 'object') {
      return null;
    }
    const r = row as Record<string, unknown>;
    const id = typeof r['id'] === 'number' ? r['id'] : Number(r['id']);
    const title = r['title'];
    const date = r['date'];
    const done = r['done'];
    const tagsRaw = r['tags'];
    if (!Number.isFinite(id) || typeof title !== 'string' || typeof date !== 'string' || typeof done !== 'boolean') {
      return null;
    }
    const tags = Array.isArray(tagsRaw) ? tagsRaw.filter((t): t is string => typeof t === 'string') : [];
    return { id, title, date, done, tags };
  }

  private toRow(task: TaskItem) {
    return {
      id: task.id,
      title: task.title,
      date: task.date,
      done: task.done,
      tags: task.tags
    };
  }

  private async replaceAllRemote(tasks: TaskItem[]): Promise<void> {
    if (!this.client || tasks.length === 0) {
      return;
    }
    const { error } = await this.client.from('tasks').insert(tasks.map((t) => this.toRow(t)));
    if (error) {
      throw new Error(error.message);
    }
  }

  private loadFromLocal(): TaskItem[] {
    const raw = localStorage.getItem(this.localKey);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw) as TaskItem[];
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.filter(
        (task) =>
          typeof task.id === 'number' &&
          typeof task.title === 'string' &&
          typeof task.date === 'string' &&
          typeof task.done === 'boolean' &&
          Array.isArray(task.tags)
      );
    } catch {
      return [];
    }
  }

  private saveLocalSnapshot(tasks: TaskItem[]): void {
    localStorage.setItem(this.localKey, JSON.stringify(tasks));
  }

  private clearLocal(): void {
    localStorage.removeItem(this.localKey);
  }
}
