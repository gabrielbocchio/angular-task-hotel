import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaskItem } from './task-item.model';
import { TaskStorageService } from './task-storage.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'Gregori Hotels Booking Task App';
  subtitle = 'Gestione prenotazioni e attività — ufficio booking';

  tasks: TaskItem[] = [];
  nextId = 1;

  formTitle = '';
  formDate = this.getDateInput(new Date());
  formTags = '';

  selectedDay = '';
  activeTag = '';

  editingTaskId: number | null = null;
  editTitle = '';
  editDate = '';
  editTags = '';

  isLoadingTasks = false;
  loadError = '';
  syncError = '';

  private unsubscribeRemote: (() => void) | null = null;
  private reloadQueued = false;

  constructor(private readonly storage: TaskStorageService) {}

  get usesCloud(): boolean {
    return this.storage.usesSharedStorage;
  }

  get storageBadge(): string {
    return this.usesCloud ? 'Archivio condiviso (cloud)' : 'Solo questo dispositivo (locale)';
  }

  async ngOnInit(): Promise<void> {
    await this.reloadTasksFromStorage();
    this.unsubscribeRemote = this.storage.subscribeToRemoteChanges(() => {
      void this.queueReloadFromRemote();
    });
  }

  ngOnDestroy(): void {
    this.unsubscribeRemote?.();
    this.unsubscribeRemote = null;
  }

  async reloadTasksFromStorage(): Promise<void> {
    this.isLoadingTasks = true;
    this.loadError = '';
    try {
      this.tasks = await this.storage.loadTasks();
      this.nextId =
        this.tasks.length > 0 ? Math.max(...this.tasks.map((task) => task.id)) + 1 : 1;
    } catch (err) {
      this.loadError =
        err instanceof Error ? err.message : 'Impossibile caricare le attività.';
      this.tasks = [];
      this.nextId = 1;
    } finally {
      this.isLoadingTasks = false;
    }
  }

  async addTask(): Promise<void> {
    const title = this.formTitle.trim();
    if (!title || !this.formDate) {
      return;
    }

    const task: TaskItem = {
      id: this.nextId++,
      title,
      date: this.formDate,
      done: false,
      tags: this.parseTags(this.formTags)
    };

    this.tasks = [...this.tasks, task];
    this.formTitle = '';
    this.formTags = '';
    await this.persistAfterMutation('insert', task);
  }

  startEdit(task: TaskItem): void {
    this.editingTaskId = task.id;
    this.editTitle = task.title;
    this.editDate = task.date;
    this.editTags = task.tags.join(', ');
  }

  async saveEdit(): Promise<void> {
    if (this.editingTaskId === null) {
      return;
    }

    const title = this.editTitle.trim();
    if (!title || !this.editDate) {
      return;
    }

    const updated: TaskItem = {
      id: this.editingTaskId,
      title,
      date: this.editDate,
      done:
        this.tasks.find((task) => task.id === this.editingTaskId)?.done ?? false,
      tags: this.parseTags(this.editTags)
    };

    this.tasks = this.tasks.map((task) => (task.id === this.editingTaskId ? updated : task));

    await this.persistAfterMutation('update', updated);
    this.cancelEdit();
  }

  cancelEdit(): void {
    this.editingTaskId = null;
    this.editTitle = '';
    this.editDate = '';
    this.editTags = '';
  }

  async toggleDone(taskId: number): Promise<void> {
    const updated = this.tasks.find((task) => task.id === taskId);
    if (!updated) {
      return;
    }
    const next: TaskItem = { ...updated, done: !updated.done };
    this.tasks = this.tasks.map((task) => (task.id === taskId ? next : task));
    await this.persistAfterMutation('update', next);
  }

  async removeTask(taskId: number): Promise<void> {
    this.tasks = this.tasks.filter((task) => task.id !== taskId);
    await this.persistAfterMutation('delete', taskId);
    if (this.editingTaskId === taskId) {
      this.cancelEdit();
    }
  }

  setTagFilter(tag: string): void {
    this.activeTag = this.activeTag === tag ? '' : tag;
  }

  clearAllFilters(): void {
    this.selectedDay = '';
    this.activeTag = '';
  }

  get filteredTasks(): TaskItem[] {
    return this.sortedTasks.filter((task) => {
      const dayMatch = this.selectedDay ? task.date === this.selectedDay : true;
      const tagMatch = this.activeTag ? task.tags.includes(this.activeTag) : true;
      return dayMatch && tagMatch;
    });
  }

  get sortedTasks(): TaskItem[] {
    return [...this.tasks].sort((a, b) => {
      const byDate = a.date.localeCompare(b.date);
      return byDate !== 0 ? byDate : a.title.localeCompare(b.title);
    });
  }

  get availableTags(): string[] {
    const tags = new Set(this.tasks.flatMap((task) => task.tags));
    return [...tags].sort((a, b) => a.localeCompare(b));
  }

  tagAccent(tag: string): string {
    const hues = ['gold', 'teal', 'wine', 'copper', 'forest', 'slate'];
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
      hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return hues[Math.abs(hash) % hues.length];
  }

  formatDateShort(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return new Intl.DateTimeFormat('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit'
    }).format(date);
  }

  private parseTags(raw: string): string[] {
    return [...new Set(raw.split(',').map((tag) => tag.trim()).filter(Boolean))];
  }

  private getDateInput(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private async queueReloadFromRemote(): Promise<void> {
    if (this.reloadQueued || this.isLoadingTasks) {
      return;
    }
    this.reloadQueued = true;
    try {
      await this.reloadTasksFromStorage();
    } finally {
      this.reloadQueued = false;
    }
  }

  private async persistAfterMutation(
    mode: 'insert' | 'update' | 'delete',
    payload: TaskItem | number
  ): Promise<void> {
    this.syncError = '';
    try {
      if (!this.storage.usesSharedStorage) {
        this.storage.saveLocalTasks(this.tasks);
        return;
      }
      if (mode === 'insert' && typeof payload !== 'number') {
        await this.storage.persistInsert(payload);
      } else if (mode === 'update' && typeof payload !== 'number') {
        await this.storage.persistUpdate(payload);
      } else if (mode === 'delete' && typeof payload === 'number') {
        await this.storage.persistDelete(payload);
      }
    } catch (err) {
      this.syncError =
        err instanceof Error ? err.message : 'Errore durante il salvataggio sul cloud.';
    }
  }
}
