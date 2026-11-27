import { useState, useEffect } from "react";
import type { FormEvent } from "react";

import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
  toUpdate,
  PRIORITIES,
} from "./services/taskService";
import type { Task, Priority } from "./services/taskService";
import "./App.css";

type Filter = "all" | "pending" | "completed";

type DetailsForm = {
  title: string;
  description: string;
  priority: Priority;
  dueDate: string;
};

function getMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong";
}

// "2026-10-30T00:00:00" -> "30 Oct 2026"
function formatDate(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// "2026-10-28T05:29:21Z" -> "28 Oct 2026, 10:59 am" (in the user's time zone)
function formatDateTime(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// The date input needs "yyyy-mm-dd"
function toDateInput(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

function dueLabel(task: Task) {
  if (!task.dueDate || task.isCompleted || task.daysUntilDue === null) return "";
  const days = task.daysUntilDue;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days > 1) return `Due in ${days} days`;
  return `Overdue by ${-days} day${days === -1 ? "" : "s"}`;
}

function statusClass(task: Task) {
  if (task.isCompleted) return "badge-done";
  if (task.isOverdue) return "badge-overdue";
  return "badge-pending";
}

function App() {

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState<Priority>("Medium");
  const [newDueDate, setNewDueDate] = useState("");
  const [creating, setCreating] = useState(false);

  const [filter, setFilter] = useState<Filter>("all");

  // Inline editing
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");

  // Ids of tasks with a request in flight, so their buttons can be disabled
  const [busyIds, setBusyIds] = useState<number[]>([]);

  // Filters the list down to one task id as the user types
  const [searchId, setSearchId] = useState("");

  // Details popup (GET api/tasks/{id})
  const [details, setDetails] = useState<Task | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  // Editing inside the details popup
  const [detailsForm, setDetailsForm] = useState<DetailsForm | null>(null);

  async function loadTasks() {
    try {
      setLoading(true);
      setError("");
      const res = await getTasks();

      setTasks(res);
    } catch (err) {
      console.error("error occured", err);
      setError(getMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTasks();
  }, [])

  // Runs a request for one task and tracks its busy state
  async function runForTask(id: number, action: () => Promise<void>) {
    setBusyIds((ids) => [...ids, id]);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(getMessage(err));
    } finally {
      setBusyIds((ids) => ids.filter((x) => x !== id));
    }
  }

  function replaceTask(updated: Task) {
    setTasks((list) => list.map((t) => (t.id === updated.id ? updated : t)));
    setDetails((d) => (d && d.id === updated.id ? updated : d));
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;

    try {
      setCreating(true);
      setError("");
      const created = await createTask({
        title,
        priority: newPriority,
        dueDate: newDueDate || null,
      });
      setTasks((list) => [...list, created]);
      setNewTitle("");
      setNewPriority("Medium");
      setNewDueDate("");
    } catch (err) {
      setError(getMessage(err));
    } finally {
      setCreating(false);
    }
  }

  function handleToggle(task: Task) {
    runForTask(task.id, async () => {
      const updated = await updateTask(task.id, toUpdate(task, { isCompleted: !task.isCompleted }));
      replaceTask(updated);
    });
  }

  function startEdit(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditTitle("");
  }

  function handleSaveEdit(task: Task) {
    const title = editTitle.trim();
    if (!title) return;

    runForTask(task.id, async () => {
      const updated = await updateTask(task.id, toUpdate(task, { title }));
      replaceTask(updated);
      cancelEdit();
    });
  }

  function handleDelete(task: Task) {
    if (!window.confirm(`Delete "${task.title}"?`)) return;

    runForTask(task.id, async () => {
      await deleteTask(task.id);
      setTasks((list) => list.filter((t) => t.id !== task.id));
      setDetails((d) => (d && d.id === task.id ? null : d));
      if (editingId === task.id) cancelEdit();
    });
  }

  async function showDetails(id: number) {
    try {
      setDetailsLoading(true);
      setDetailsError("");
      setDetails(null);
      const task = await getTaskById(id);
      setDetails(task);
    } catch (err) {
      setDetailsError(getMessage(err));
    } finally {
      setDetailsLoading(false);
    }
  }

  function closeDetails() {
    setDetails(null);
    setDetailsError("");
    setDetailsForm(null);
  }

  function startDetailsEdit(task: Task) {
    setDetailsForm({
      title: task.title,
      description: task.description ?? "",
      priority: task.priority,
      dueDate: toDateInput(task.dueDate),
    });
  }

  function handleSaveDetails(e: FormEvent, task: Task) {
    e.preventDefault();
    if (!detailsForm || !detailsForm.title.trim()) return;

    runForTask(task.id, async () => {
      const updated = await updateTask(
        task.id,
        toUpdate(task, {
          title: detailsForm.title.trim(),
          description: detailsForm.description.trim() || null,
          priority: detailsForm.priority,
          dueDate: detailsForm.dueDate || null,
        }),
      );
      replaceTask(updated);
      setDetailsForm(null);
    });
  }

  const completedCount = tasks.filter((t) => t.isCompleted).length;
  const overdueCount = tasks.filter((t) => t.isOverdue).length;

  const trimmedSearch = searchId.trim();

  const visibleTasks = tasks.filter((t) => {
    if (trimmedSearch && t.id !== Number(trimmedSearch)) return false;
    return filter === "all" ? true : filter === "completed" ? t.isCompleted : !t.isCompleted;
  });

  function getEmptyMessage() {
    if (tasks.length === 0) return "No tasks yet. Add one above.";
    if (trimmedSearch) {
      return filter === "all"
        ? `No task found with id ${trimmedSearch}.`
        : `No ${filter} task found with id ${trimmedSearch}.`;
    }
    return `No ${filter} tasks.`;
  }

  const showPanel = detailsLoading || details !== null || detailsError !== "";

  // Close the details popup with the Escape key
  useEffect(() => {
    if (!showPanel) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeDetails();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showPanel]);

  return (
    <main className="task-page">
      <header className="task-header">
        <div>
          <h1>Task Management</h1>
          <p className="subtitle">Tasks from .NET API</p>
        </div>
        <button className="btn btn-ghost" onClick={loadTasks} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      <div className="stats">
        <div className="stat">
          <span className="stat-value">{tasks.length}</span>
          <span className="stat-label">Total</span>
        </div>
        <div className="stat">
          <span className="stat-value">{completedCount}</span>
          <span className="stat-label">Completed</span>
        </div>
        <div className="stat">
          <span className="stat-value">{tasks.length - completedCount}</span>
          <span className="stat-label">Pending</span>
        </div>
        <div className={`stat ${overdueCount > 0 ? "stat-alert" : ""}`}>
          <span className="stat-value">{overdueCount}</span>
          <span className="stat-label">Overdue</span>
        </div>
      </div>

      <div className="toolbar">
        <form className="inline-form grow" onSubmit={handleCreate}>
          <input
            className="input"
            placeholder="Add a new task..."
            value={newTitle}
            maxLength={100}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <select
            className="input input-select"
            aria-label="Priority"
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as Priority)}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <input
            className="input input-date"
            type="date"
            aria-label="Due date"
            value={newDueDate}
            onChange={(e) => setNewDueDate(e.target.value)}
          />
          <button className="btn btn-primary" disabled={creating || !newTitle.trim()}>
            {creating ? "Adding..." : "Add"}
          </button>
        </form>

        <div className="inline-form search">
          <input
            className="input input-id"
            type="number"
            min={1}
            placeholder="Search by id"
            aria-label="Search by task id"
            value={searchId}
            onChange={(e) => setSearchId(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setSearchId("")}
          />
          {searchId && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearchId("")}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="status status-error">
          <span>{error}</span>
          <button className="link" onClick={() => setError("")}>Dismiss</button>
        </div>
      )}

      {showPanel && (
        <div className="modal-backdrop" onClick={closeDetails}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="details-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="details-head">
              <h2 id="details-title">{detailsForm ? "Edit task" : "Task details"}</h2>
              <button className="modal-close" onClick={closeDetails} aria-label="Close" autoFocus>
                ×
              </button>
            </div>

            {detailsLoading && <p>Loading task...</p>}

            {detailsError && <p className="text-error">{detailsError}</p>}

            {details && detailsForm && (
              <form className="details-form" onSubmit={(e) => handleSaveDetails(e, details)}>
                <label>
                  Title
                  <input
                    className="input"
                    value={detailsForm.title}
                    maxLength={100}
                    required
                    onChange={(e) => setDetailsForm({ ...detailsForm, title: e.target.value })}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    className="input"
                    rows={4}
                    maxLength={500}
                    placeholder="Add more details..."
                    value={detailsForm.description}
                    onChange={(e) => setDetailsForm({ ...detailsForm, description: e.target.value })}
                  />
                  <span className="char-count">{detailsForm.description.length}/500</span>
                </label>
                <div className="form-row">
                  <label>
                    Priority
                    <select
                      className="input"
                      value={detailsForm.priority}
                      onChange={(e) => setDetailsForm({ ...detailsForm, priority: e.target.value as Priority })}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Due date
                    <input
                      className="input"
                      type="date"
                      value={detailsForm.dueDate}
                      onChange={(e) => setDetailsForm({ ...detailsForm, dueDate: e.target.value })}
                    />
                  </label>
                </div>

                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setDetailsForm(null)}>
                    Cancel
                  </button>
                  <button
                    className="btn btn-primary"
                    disabled={busyIds.includes(details.id) || !detailsForm.title.trim()}
                  >
                    {busyIds.includes(details.id) ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            )}

            {details && !detailsForm && (
              <>
                <div className="details-title-row">
                  <h3 className={details.isCompleted ? "is-done" : ""}>{details.title}</h3>
                  <span className="task-id">#{details.id}</span>
                </div>

                <div className="details-badges">
                  <span className={`badge ${statusClass(details)}`}>{details.status}</span>
                  <span className={`badge priority-${details.priority.toLowerCase()}`}>
                    {details.priority} priority
                  </span>
                </div>

                <p className={`details-description ${details.description ? "" : "muted"}`}>
                  {details.description || "No description added."}
                </p>

                <dl className="details-grid">
                  <dt>Due date</dt>
                  <dd>
                    {formatDate(details.dueDate)}
                    {dueLabel(details) && (
                      <span className={`due-note ${details.isOverdue ? "text-error" : ""}`}>
                        {" "}({dueLabel(details)})
                      </span>
                    )}
                  </dd>
                  <dt>Created</dt>
                  <dd>{formatDateTime(details.createdAt)}</dd>
                  <dt>Last updated</dt>
                  <dd>{formatDateTime(details.updatedAt)}</dd>
                  {details.completedAt && (
                    <>
                      <dt>Completed</dt>
                      <dd>{formatDateTime(details.completedAt)}</dd>
                    </>
                  )}
                </dl>

                <div className="modal-actions">
                  <button className="btn btn-ghost" onClick={() => startDetailsEdit(details)}>
                    Edit details
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() => handleToggle(details)}
                    disabled={busyIds.includes(details.id)}
                  >
                    {details.isCompleted ? "Mark as pending" : "Mark as completed"}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <div className="filters" role="tablist">
        {(["all", "pending", "completed"] as Filter[]).map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            className={`filter ${filter === f ? "active" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {loading && tasks.length === 0 ? (
        <div className="status">Loading tasks...</div>
      ) : visibleTasks.length === 0 ? (
        <div className="status">{getEmptyMessage()}</div>
      ) : (
        <ul className="task-list">
          {visibleTasks.map((task) => {
            const busy = busyIds.includes(task.id);
            const editing = editingId === task.id;

            return (
              <li
                key={task.id}
                className={`task-card ${task.isCompleted ? "done" : ""} ${busy ? "busy" : ""}`}
              >
                <button
                  className="task-check"
                  onClick={() => handleToggle(task)}
                  disabled={busy || editing}
                  aria-label={task.isCompleted ? "Mark as pending" : "Mark as completed"}
                  title={task.isCompleted ? "Mark as pending" : "Mark as completed"}
                >
                  {task.isCompleted ? "✓" : ""}
                </button>

                {editing ? (
                  <form
                    className="inline-form grow"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveEdit(task);
                    }}
                  >
                    <input
                      className="input"
                      value={editTitle}
                      maxLength={100}
                      autoFocus
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => e.key === "Escape" && cancelEdit()}
                    />
                    <button className="btn btn-primary" disabled={busy || !editTitle.trim()}>
                      Save
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={cancelEdit}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="task-body">
                      <span className="task-title">{task.title}</span>
                      <span className="task-meta">
                        <span>ID: {task.id}</span>
                        <span className={`priority-dot priority-${task.priority.toLowerCase()}`}>
                          {task.priority}
                        </span>
                        {dueLabel(task) && (
                          <span className={task.isOverdue ? "text-error" : ""}>{dueLabel(task)}</span>
                        )}
                      </span>
                    </div>

                    <span className={`badge ${statusClass(task)}`}>{task.status}</span>

                    <div className="task-actions">
                      <button className="btn btn-small" onClick={() => showDetails(task.id)} disabled={busy}>
                        View
                      </button>
                      <button className="btn btn-small" onClick={() => startEdit(task)} disabled={busy}>
                        Edit
                      </button>
                      <button className="btn btn-small btn-danger" onClick={() => handleDelete(task)} disabled={busy}>
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  )

}

export default App;
