const API_URL = "http://localhost:5185/api/tasks";

export type Priority = "Low" | "Medium" | "High";

export const PRIORITIES: Priority[] = ["High", "Medium", "Low"];

export type Task = {
  id: number;
  title: string;
  description: string | null;
  priority: Priority;
  dueDate: string | null;
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string | null;
  completedAt: string | null;
  // Calculated by the API
  status: "Pending" | "Due today" | "Overdue" | "Completed";
  isOverdue: boolean;
  daysUntilDue: number | null;
};

export type TaskCreate = {
  title: string;
  description?: string | null;
  priority: Priority;
  dueDate?: string | null;
};

// PUT replaces the whole task, so every editable field must be sent
export type TaskUpdate = TaskCreate & {
  isCompleted: boolean;
};

// Builds a full update body from an existing task, with optional changes
export function toUpdate(task: Task, changes: Partial<TaskUpdate> = {}): TaskUpdate {
  return {
    title: task.title,
    description: task.description,
    priority: task.priority,
    dueDate: task.dueDate,
    isCompleted: task.isCompleted,
    ...changes,
  };
}

// Reads the error message the .NET API sends back:
// - { message: "..." } from NotFound
// - { errors: { Title: ["..."] } } from model validation
async function getErrorMessage(response: Response, fallback: string) {
  try {
    const body = await response.json();

    if (body?.message) {
      return body.message as string;
    }

    if (body?.errors) {
      const messages = Object.values(body.errors as Record<string, string[]>).flat();
      if (messages.length > 0) {
        return messages.join(" ");
      }
    }
  } catch {
    // Body was empty or not JSON
  }

  return fallback;
}

export async function getTasks(): Promise<Task[]> {
  const response = await fetch(API_URL);

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, "Failed to fetch tasks"));
  }

  return response.json();
}

export async function getTaskById(id: number): Promise<Task> {
  const response = await fetch(`${API_URL}/${id}`);

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `Failed to fetch task #${id}`));
  }

  return response.json();
}

export async function createTask(task: TaskCreate): Promise<Task> {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(task),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, "Failed to create task"));
  }

  return response.json();
}

export async function updateTask(id: number, task: TaskUpdate): Promise<Task> {
  const response = await fetch(`${API_URL}/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(task),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `Failed to update task #${id}`));
  }

  return response.json();
}

export async function deleteTask(id: number): Promise<void> {
  const response = await fetch(`${API_URL}/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `Failed to delete task #${id}`));
  }
}
