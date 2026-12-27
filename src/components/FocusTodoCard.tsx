"use client";

import { useState } from "react";
import { ArrowRight, Check, ListTodo, Loader2, Plus, Trash2 } from "lucide-react";
import { formatRelative } from "@/lib/date";
import { apiFetch, errorMessage } from "@/lib/client";
import type { CheckIn, FocusCategory, FocusTodo, ViewMode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/Button";
import { Input, Select } from "./ui/Field";
import { useToast } from "./ui/Toast";

const CATEGORIES: { value: FocusCategory; label: string; tone: string }[] = [
  { value: "RESEARCH", label: "Research", tone: "border-violet-500/25 bg-violet-500/10 text-violet-200" },
  { value: "DOCS", label: "Docs", tone: "border-sky-500/25 bg-sky-500/10 text-sky-200" },
  { value: "LEARNING", label: "Learning", tone: "border-indigo-500/25 bg-indigo-500/10 text-indigo-200" },
  { value: "CODING", label: "Coding", tone: "border-emerald-500/25 bg-emerald-500/10 text-emerald-200" },
  { value: "REVIEW", label: "Review", tone: "border-amber-500/25 bg-amber-500/10 text-amber-200" },
];

interface FocusTodoCardProps {
  todos: FocusTodo[];
  adminName: string;
  mode: ViewMode;
  now: Date;
  onTodosChange?: (todos: FocusTodo[]) => void;
  todayCheckInId?: string;
  onCheckInUpdated?: (checkIn: CheckIn) => void;
}

export function FocusTodoCard({
  todos,
  adminName,
  mode,
  now,
  onTodosChange,
  todayCheckInId,
  onCheckInUpdated,
}: FocusTodoCardProps) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [category, setCategory] = useState<FocusCategory>("RESEARCH");
  const [adding, setAdding] = useState(false);
  const [pendingTodoId, setPendingTodoId] = useState<string | null>(null);
  const [loggingTodoId, setLoggingTodoId] = useState<string | null>(null);
  const isOwner = mode === "owner";
  const openCount = todos.filter((todo) => !todo.done).length;
  const sortedTodos = [...todos].sort((a, b) => Number(a.done) - Number(b.done));

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !onTodosChange || adding || pendingTodoId) return;
    setAdding(true);
    try {
      const result = await apiFetch<{ todo: FocusTodo }>("/api/todos", {
        method: "POST",
        body: { text: trimmed, category },
      });
      onTodosChange([result.todo, ...todos]);
      setText("");
      toast({ variant: "success", title: "Focus task added", description: result.todo.text });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't add focus task", description: errorMessage(error) });
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(todo: FocusTodo) {
    if (!onTodosChange || adding || pendingTodoId) return;
    setPendingTodoId(todo.id);
    try {
      const result = await apiFetch<{ todo: FocusTodo }>(`/api/todos/${encodeURIComponent(todo.id)}`, {
        method: "PATCH",
      });
      onTodosChange(todos.map((item) => (item.id === todo.id ? result.todo : item)));
    } catch (error) {
      toast({ variant: "error", title: "Couldn't update focus task", description: errorMessage(error) });
    } finally {
      setPendingTodoId(null);
    }
  }

  async function handleDelete(todo: FocusTodo) {
    if (!onTodosChange || adding || pendingTodoId) return;
    setPendingTodoId(todo.id);
    try {
      await apiFetch<{ ok: true }>(`/api/todos/${encodeURIComponent(todo.id)}`, { method: "DELETE" });
      onTodosChange(todos.filter((item) => item.id !== todo.id));
    } catch (error) {
      toast({ variant: "error", title: "Couldn't delete focus task", description: errorMessage(error) });
    } finally {
      setPendingTodoId(null);
    }
  }

  async function handleLog(todo: FocusTodo) {
    if (!todayCheckInId || !onCheckInUpdated || loggingTodoId) return;
    setLoggingTodoId(todo.id);
    try {
      const result = await apiFetch<{ checkIn: CheckIn }>(
        `/api/checkins/${encodeURIComponent(todayCheckInId)}/notes`,
        {
          method: "POST",
          body: { text: `Completed focus task: ${todo.text}` },
        },
      );
      onCheckInUpdated(result.checkIn);
      toast({ variant: "success", title: "Added to today's check-in", description: todo.text });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't log focus task", description: errorMessage(error) });
    } finally {
      setLoggingTodoId(null);
    }
  }

  return (
    <section aria-labelledby="focus-todos-heading" className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ListTodo className="size-4 shrink-0 text-indigo-300" aria-hidden />
          <h2 id="focus-todos-heading" className="truncate text-sm font-semibold tracking-tight text-zinc-100">
            {isOwner ? "Daily Focus" : `What ${adminName} is focusing on`}
          </h2>
        </div>
        <span className="font-mono text-[10px] tabular-nums text-zinc-500">
          {openCount} open · {todos.length} total
        </span>
      </div>

      {isOwner ? (
        <form onSubmit={handleAdd} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={200}
            required
            disabled={Boolean(pendingTodoId)}
            aria-label="New focus task"
            placeholder="Reading MongoDB indexing docs"
            className="bg-canvas/80"
          />
          <Select
            value={category}
            onChange={(event) => setCategory(event.target.value as FocusCategory)}
            disabled={Boolean(pendingTodoId)}
            aria-label="Focus task category"
            className="sm:w-36 [&>select]:bg-canvas/80"
          >
            {CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={adding || Boolean(pendingTodoId) || !text.trim()}
          >
            <Plus className="size-3.5" aria-hidden />
            {adding ? "Adding…" : "Add"}
          </Button>
        </form>
      ) : null}

      {sortedTodos.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-line-2 px-3 py-3 text-xs text-zinc-500">
          {isOwner ? "Add research, reading, or quick tasks for today." : "No focus tasks shared yet."}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-white/5">
          {sortedTodos.map((todo) => {
            const categoryInfo = CATEGORIES.find((item) => item.value === todo.category) ?? CATEGORIES[0];
            const busy = pendingTodoId === todo.id;
            return (
              <li key={todo.id} className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
                {isOwner ? (
                  <input
                    type="checkbox"
                    checked={todo.done}
                    onChange={() => void handleToggle(todo)}
                    disabled={adding || Boolean(pendingTodoId)}
                    aria-label={`${todo.done ? "Reopen" : "Complete"} ${todo.text}`}
                    className="size-4 shrink-0 accent-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                  />
                ) : (
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded border",
                      todo.done ? "border-indigo-400/60 bg-indigo-500/20 text-indigo-200" : "border-line-strong",
                    )}
                    aria-hidden
                  >
                    {todo.done ? <Check className="size-3" /> : null}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "break-words text-[13px] leading-snug",
                      todo.done ? "text-zinc-500 line-through" : "text-zinc-200",
                    )}
                  >
                    {todo.text}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider",
                        categoryInfo.tone,
                      )}
                    >
                      {categoryInfo.label}
                    </span>
                    <time
                      className="font-mono text-[10px] tabular-nums text-zinc-600"
                      dateTime={todo.createdAt}
                      title={new Date(todo.createdAt).toLocaleString()}
                    >
                      {formatRelative(todo.createdAt, now)}
                    </time>
                  </div>
                </div>
                {isOwner ? (
                  <div className="flex shrink-0 items-center gap-1">
                    {todo.done ? (
                      <button
                        type="button"
                        onClick={() => void handleLog(todo)}
                        disabled={!todayCheckInId || loggingTodoId !== null}
                        aria-label={`Log completion of ${todo.text} in today's check-in`}
                        title={
                          todayCheckInId
                            ? "Add this completed task to today's check-in"
                            : "Create today's check-in before logging this task"
                        }
                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[10px] font-medium text-indigo-300 transition-colors hover:bg-indigo-500/10 hover:text-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {loggingTodoId === todo.id ? (
                          <Loader2 className="size-3 animate-spin" aria-hidden />
                        ) : (
                          <ArrowRight className="size-3" aria-hidden />
                        )}
                        Log
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleDelete(todo)}
                      disabled={adding || Boolean(pendingTodoId) || loggingTodoId !== null}
                      aria-label={`Delete ${todo.text}`}
                      title="Delete focus task"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:opacity-50"
                    >
                      {busy ? <span className="size-3 animate-pulse rounded-full bg-zinc-500" /> : <Trash2 className="size-3.5" aria-hidden />}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
