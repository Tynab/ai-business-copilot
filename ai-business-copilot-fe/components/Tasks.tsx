"use client";

import { useState } from "react";
import { AlertTriangle, Clock3, UserRound } from "lucide-react";

import { api } from "@/lib/api";
import { formatDate, priorityText, taskStatusLabel } from "@/lib/format";
import type { BusinessTask, TaskStatus } from "@/lib/types";

const COLUMNS: TaskStatus[] = ["todo", "in_progress", "done"];

export function Tasks({
  tasks,
  setTasks,
  canEdit,
  onChanged,
}: {
  tasks: BusinessTask[];
  setTasks: (update: (tasks: BusinessTask[]) => BusinessTask[]) => void;
  canEdit: boolean;
  onChanged?: () => void;
}) {
  const [error, setError] = useState("");

  const move = async (task: BusinessTask, status: TaskStatus) => {
    setError("");
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, status } : item)));
    try {
      const saved = await api.updateTask(task.id, status);
      setTasks((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      onChanged?.();
    } catch (requestError) {
      setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, status: task.status } : item)));
      setError(requestError instanceof Error ? requestError.message : "Không thể cập nhật công việc.");
    }
  };

  return (
    <>
      {error && (
        <div className="offline-banner" role="alert">
          <AlertTriangle size={16} /> {error}
        </div>
      )}
      <div className="kanban">
        {COLUMNS.map((column) => {
          const columnTasks = tasks.filter((task) => task.status === column);
          return (
            <section className="kanban-column" key={column} aria-label={taskStatusLabel[column]}>
              <header>
                <div>
                  <span className={`column-dot ${column}`} />
                  <strong>{taskStatusLabel[column]}</strong>
                </div>
                <em>{columnTasks.length}</em>
              </header>
              <div className="task-stack">
                {columnTasks.map((task) => (
                  <article className="task-card" key={task.id}>
                    <div className="task-top">
                      <span className={`priority-label ${task.priority}`}>{priorityText(task.priority)}</span>
                      <Clock3 size={15} />
                    </div>
                    <h3>{task.title}</h3>
                    <p>{task.description || "Chưa có mô tả chi tiết."}</p>
                    <div className="task-footer">
                      <span>
                        <UserRound size={14} />
                        {task.assignee}
                      </span>
                      <span>{formatDate(task.due_date)}</span>
                    </div>
                    {canEdit && (
                      <div className="move-actions">
                        {COLUMNS.filter((target) => target !== column).map((target) => (
                          <button key={target} onClick={() => move(task, target)}>
                            {taskStatusLabel[target]}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
