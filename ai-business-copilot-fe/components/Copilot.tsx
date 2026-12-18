"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Bot, Command, Send, Sparkles } from "lucide-react";

import { api } from "@/lib/api";
import { firstName } from "@/lib/format";
import type { BusinessTask, CopilotResponse } from "@/lib/types";

import { ApprovalModal } from "./ApprovalModal";
import { VisualizationRenderer } from "./VisualizationRenderer";

type ChatEntry = { id: number; role: "user" | "assistant"; text: string; response?: CopilotResponse };
type ApprovalOutcome = "approved" | "rejected" | "handled";

const OUTCOME_LABEL: Record<ApprovalOutcome, string> = {
  approved: "Đã phê duyệt",
  rejected: "Đã từ chối",
  handled: "Đã được xử lý trước đó",
};

export const COPILOT_SUGGESTIONS = [
  "Tóm tắt tình hình doanh nghiệp",
  "Khách hàng nào chưa liên hệ 30 ngày?",
  "Có công việc nào quá hạn?",
  "Tìm trên web tin mới về AI CRM",
];

export function Copilot({
  userName,
  canApprove,
  onTaskCreated,
}: {
  userName: string;
  canApprove: boolean;
  onTaskCreated: (task: BusinessTask) => void;
}) {
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  // Id of the chat entry whose proposal is open for review.
  const [reviewing, setReviewing] = useState<number>();
  // A proposal can be settled once; afterwards its entry shows the outcome instead of a button.
  const [outcomes, setOutcomes] = useState<Record<number, ApprovalOutcome>>({});

  const [history, setHistory] = useState<ChatEntry[]>(() => [
    {
      id: 0,
      role: "assistant",
      text: `Chào ${firstName(userName)}! Tôi có thể phân tích KPI, tìm khách hàng lâu chưa liên hệ hoặc kiểm tra công việc quá hạn. Bạn muốn bắt đầu từ đâu?`,
    },
  ]);

  const reviewedEntry = history.find((item) => item.id === reviewing);
  const approvalToReview = reviewedEntry?.response?.approval ?? undefined;

  const settle = (outcome: ApprovalOutcome) => {
    if (reviewing !== undefined) setOutcomes((current) => ({ ...current, [reviewing]: outcome }));
    setReviewing(undefined);
  };

  const push = (entry: Omit<ChatEntry, "id">) => setHistory((current) => [...current, { ...entry, id: nextId.current++ }]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [history, loading]);

  const send = async (text = message) => {
    const question = text.trim();
    if (!question || loading) return;
    setMessage("");
    push({ role: "user", text: question });
    setLoading(true);
    try {
      const response = await api.copilot(question);
      push({ role: "assistant", text: response.answer, response });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Lỗi không xác định";
      push({ role: "assistant", text: `Không thể xử lý yêu cầu: ${detail}` });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="copilot-layout">
      <section className="chat-panel">
        <div className="chat-heading">
          <div className="copilot-icon">
            <Sparkles size={20} />
          </div>
          <div>
            <strong>Orbit Copilot</strong>
            <span>
              <i /> Sẵn sàng hỗ trợ
            </span>
          </div>
        </div>
        <div className="messages" aria-live="polite">
          {history.map((item) => (
            <div className={`message ${item.role}`} key={item.id}>
              {item.role === "assistant" && (
                <div className="bot-avatar">
                  <Bot size={17} />
                </div>
              )}
              <div className="bubble">
                <p>{item.text}</p>
                {item.response?.visualizations?.length ? (
                  <div className="chat-visualizations">
                    {item.response.visualizations.map((visualization, index) => (
                      <VisualizationRenderer key={`${visualization.title}-${index}`} visualization={visualization} />
                    ))}
                  </div>
                ) : null}
                {item.response?.traces?.length ? (
                  <details>
                    <summary>
                      <Command size={14} /> Đã dùng {item.response.traces.length} công cụ
                    </summary>
                    {item.response.traces.map((trace, index) => (
                      <code key={index}>
                        {trace.tool}({JSON.stringify(trace.arguments)})
                      </code>
                    ))}
                  </details>
                ) : null}
                {item.response?.approval && (
                  <div className="approval">
                    <AlertTriangle size={17} />
                    <div>
                      <strong>
                        {outcomes[item.id] ? OUTCOME_LABEL[outcomes[item.id]] : canApprove ? "Cần phê duyệt" : "Chờ quản lý phê duyệt"}
                      </strong>
                      <span>{item.response.approval.reason}</span>
                    </div>
                    {canApprove && !outcomes[item.id] && <button onClick={() => setReviewing(item.id)}>Kiểm tra</button>}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="message assistant">
              <div className="bot-avatar">
                <Bot size={17} />
              </div>
              <div className="bubble typing" aria-label="Copilot đang trả lời">
                <i />
                <i />
                <i />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
        <div className="suggestions">
          {COPILOT_SUGGESTIONS.map((suggestion) => (
            <button key={suggestion} onClick={() => send(suggestion)} disabled={loading}>
              {suggestion}
            </button>
          ))}
        </div>
        <div className="composer">
          <textarea
            aria-label="Câu hỏi cho Copilot"
            value={message}
            maxLength={2000}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
            placeholder="Hỏi Copilot về doanh nghiệp của bạn..."
          />
          <button onClick={() => send()} disabled={loading || !message.trim()} aria-label="Gửi">
            <Send size={18} />
          </button>
          <span>Enter để gửi · Shift + Enter xuống dòng</span>
        </div>
      </section>
      {approvalToReview && (
        <ApprovalModal
          approval={approvalToReview}
          onClose={() => setReviewing(undefined)}
          onApproved={(task) => {
            onTaskCreated(task);
            settle("approved");
            push({
              role: "assistant",
              text: `Đã phê duyệt và tạo công việc “${task.title}”. Bạn có thể xem công việc mới trong bảng Kanban.`,
            });
          }}
          onRejected={() => {
            settle("rejected");
            push({ role: "assistant", text: "Đã từ chối đề xuất. Không có công việc nào được tạo." });
          }}
          onAlreadyHandled={() => {
            settle("handled");
            push({ role: "assistant", text: "Đề xuất này đã được phê duyệt hoặc từ chối trước đó, nên không tạo thêm công việc." });
          }}
        />
      )}
    </div>
  );
}
