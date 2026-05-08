import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface TaskItem {
  id: number;
  title: string;
  date: string;
  done: boolean;
  tags: string[];
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  title = 'Agenda Attivita';
  private readonly storageKey = 'task-calendar-app.tasks';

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

  ngOnInit(): void {
    this.loadTasks();
  }

  addTask(): void {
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
    this.saveTasks();
  }

  startEdit(task: TaskItem): void {
    this.editingTaskId = task.id;
    this.editTitle = task.title;
    this.editDate = task.date;
    this.editTags = task.tags.join(', ');
  }

  saveEdit(): void {
    if (this.editingTaskId === null) {
      return;
    }

    const title = this.editTitle.trim();
    if (!title || !this.editDate) {
      return;
    }

    this.tasks = this.tasks.map((task) =>
      task.id === this.editingTaskId
        ? {
            ...task,
            title,
            date: this.editDate,
            tags: this.parseTags(this.editTags)
          }
        : task
    );

    this.saveTasks();
    this.cancelEdit();
  }

  cancelEdit(): void {
    this.editingTaskId = null;
    this.editTitle = '';
    this.editDate = '';
    this.editTags = '';
  }

  toggleDone(taskId: number): void {
    this.tasks = this.tasks.map((task) =>
      task.id === taskId ? { ...task, done: !task.done } : task
    );
    this.saveTasks();
  }

  removeTask(taskId: number): void {
    this.tasks = this.tasks.filter((task) => task.id !== taskId);
    this.saveTasks();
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

  private saveTasks(): void {
    localStorage.setItem(this.storageKey, JSON.stringify(this.tasks));
  }

  private loadTasks(): void {
    const raw = localStorage.getItem(this.storageKey);
    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw) as TaskItem[];
      if (!Array.isArray(parsed)) {
        return;
      }

      this.tasks = parsed.filter(
        (task) =>
          typeof task.id === 'number' &&
          typeof task.title === 'string' &&
          typeof task.date === 'string' &&
          typeof task.done === 'boolean' &&
          Array.isArray(task.tags)
      );

      this.nextId =
        this.tasks.length > 0
          ? Math.max(...this.tasks.map((task) => task.id)) + 1
          : 1;
    } catch {
      // Ignore invalid localStorage payload and keep defaults.
    }
  }
}
