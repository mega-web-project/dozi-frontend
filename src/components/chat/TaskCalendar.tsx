import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, CircleDot, Clock, CheckCircle2, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { Project, ProjectTask, TaskStatus, TaskPriority } from "@/types/chat";
import { ChatAvatar } from "./Avatar";

interface TaskCalendarProps {
  projects: Project[];
  onTaskClick?: (task: ProjectTask, projectId: string) => void;
}

const statusConfig: Record<TaskStatus, { label: string; icon: typeof CircleDot; color: string }> = {
  todo: { label: "To Do", icon: CircleDot, color: "text-muted-foreground" },
  in_progress: { label: "In Progress", icon: Clock, color: "text-amber-500" },
  done: { label: "Done", icon: CheckCircle2, color: "text-emerald-500" },
};

const priorityColors: Record<TaskPriority, string> = {
  low: "bg-sky-500/20 border-sky-500/30",
  medium: "bg-amber-500/20 border-amber-500/30",
  high: "bg-destructive/20 border-destructive/30",
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function TaskCalendar({ projects, onTaskClick }: TaskCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  // Collect all tasks with due dates
  const tasksByDate = useMemo(() => {
    const map: Record<string, { task: ProjectTask; projectId: string; projectName: string }[]> = {};
    projects.forEach((p) => {
      p.tasks.forEach((t) => {
        if (t.dueDate) {
          const key = t.dueDate;
          if (!map[key]) map[key] = [];
          map[key].push({ task: t, projectId: p.id, projectName: p.name });
        }
      });
    });
    return map;
  }, [projects]);

  const prevMonth = () => setCurrentMonth(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(year, month + 1, 1));
  const goToday = () => setCurrentMonth(new Date());

  const monthLabel = currentMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const dateKey = (day: number) => {
    const d = new Date(year, month, day);
    return d.toISOString().split("T")[0];
  };

  // Count upcoming & overdue
  const todayStr = today.toISOString().split("T")[0];
  const overdueCount = Object.entries(tasksByDate).reduce((acc, [date, tasks]) => {
    if (date < todayStr) return acc + tasks.filter((t) => t.task.status !== "done").length;
    return acc;
  }, 0);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-1 py-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{monthLabel}</h3>
          {overdueCount > 0 && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive">
              {overdueCount} overdue
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button onClick={goToday} className="px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/10 rounded-md transition-colors">
            Today
          </button>
          <button onClick={prevMonth} className="p-1 rounded-md hover:bg-muted transition-colors text-muted-foreground">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button onClick={nextMonth} className="p-1 rounded-md hover:bg-muted transition-colors text-muted-foreground">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 gap-px mb-1">
        {DAYS.map((d) => (
          <div key={d} className="text-center text-[10px] font-medium text-muted-foreground py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-px flex-1 overflow-y-auto scrollbar-thin">
        {cells.map((day, i) => {
          if (day === null) return <div key={`e-${i}`} className="min-h-[60px]" />;
          const key = dateKey(day);
          const dayTasks = tasksByDate[key] || [];
          const isPast = key < todayStr;

          return (
            <div
              key={day}
              className={cn(
                "min-h-[60px] p-1 rounded-md border border-transparent transition-colors",
                isToday(day) && "bg-primary/5 border-primary/20",
                isPast && "opacity-60"
              )}
            >
              <div className={cn(
                "text-[11px] font-medium mb-0.5 text-center",
                isToday(day) ? "text-primary font-bold" : "text-foreground/70"
              )}>
                {day}
              </div>
              <div className="space-y-0.5">
                {dayTasks.slice(0, 3).map(({ task, projectId }) => {
                  const StatusIcon = statusConfig[task.status].icon;
                  return (
                    <button
                      key={task.id}
                      onClick={() => onTaskClick?.(task, projectId)}
                      className={cn(
                        "w-full text-left px-1 py-0.5 rounded text-[9px] leading-tight truncate border transition-colors hover:opacity-80",
                        priorityColors[task.priority]
                      )}
                      title={task.title}
                    >
                      <span className="flex items-center gap-0.5">
                        <StatusIcon className={cn("h-2.5 w-2.5 flex-shrink-0", statusConfig[task.status].color)} />
                        <span className="truncate">{task.title}</span>
                      </span>
                    </button>
                  );
                })}
                {dayTasks.length > 3 && (
                  <div className="text-[9px] text-muted-foreground text-center">+{dayTasks.length - 3} more</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
