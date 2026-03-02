import { useState, useRef, useEffect } from "react";
import { X, Plus, Trash2, FolderKanban, ChevronDown, CircleDot, Clock, CheckCircle2, ArrowRightLeft, Flag, User as UserIcon, CalendarDays, Paperclip, Link2, FileText, Bell, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { Project, ProjectTask, TaskStatus, TaskPriority, TaskAttachment, User } from "@/types/chat";
import { ChatAvatar } from "./Avatar";
import { TaskCalendar } from "./TaskCalendar";

interface ProjectBoardProps {
  chatId: string;
  participants: User[];
  projects: Project[];
  onUpdateProjects: (projects: Project[]) => void;
  onClose: () => void;
  onSendReminder?: (text: string) => void;
}

const statusConfig: Record<TaskStatus, { label: string; icon: typeof CircleDot; color: string }> = {
  todo: { label: "To Do", icon: CircleDot, color: "text-muted-foreground" },
  in_progress: { label: "In Progress", icon: Clock, color: "text-amber-500" },
  done: { label: "Done", icon: CheckCircle2, color: "text-emerald-500" },
};

const priorityConfig: Record<TaskPriority, { label: string; color: string; bg: string }> = {
  low: { label: "Low", color: "text-sky-500", bg: "bg-sky-500/10" },
  medium: { label: "Medium", color: "text-amber-500", bg: "bg-amber-500/10" },
  high: { label: "High", color: "text-destructive", bg: "bg-destructive/10" },
};

export function ProjectBoard({ chatId, participants, projects, onUpdateProjects, onClose, onSendReminder }: ProjectBoardProps) {
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [selectedProject, setSelectedProject] = useState<string | null>(projects[0]?.id || null);
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [editingTask, setEditingTask] = useState<ProjectTask | null>(null);
  const [filter, setFilter] = useState<TaskStatus | "all">("all");
  const [activeTab, setActiveTab] = useState<"tasks" | "calendar">("tasks");

  const project = projects.find((p) => p.id === selectedProject);

  const filteredTasks = project?.tasks.filter((t) => filter === "all" || t.status === filter) || [];

  const updateProject = (updated: Project) => {
    onUpdateProjects(projects.map((p) => (p.id === updated.id ? updated : p)));
  };

  const addProject = (name: string, description: string) => {
    const newProject: Project = {
      id: `proj-${Date.now()}`,
      chatId,
      name,
      description,
      createdBy: "me",
      createdAt: new Date().toLocaleDateString(),
      tasks: [],
    };
    onUpdateProjects([...projects, newProject]);
    setSelectedProject(newProject.id);
    setShowCreateProject(false);
  };

  const addTask = (title: string, description: string, assigneeId: string, priority: TaskPriority, dueDate?: string) => {
    if (!project) return;
    const newTask: ProjectTask = {
      id: `task-${Date.now()}`,
      title,
      description,
      status: "todo",
      priority,
      assigneeId,
      createdBy: "me",
      createdAt: new Date().toLocaleDateString(),
      dueDate,
      attachments: [],
    };
    updateProject({ ...project, tasks: [...project.tasks, newTask] });
    setShowCreateTask(false);
  };

  const updateTask = (taskId: string, updates: Partial<ProjectTask>) => {
    if (!project) return;
    updateProject({
      ...project,
      tasks: project.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              ...updates,
              ...(updates.status === "done" ? { completedAt: new Date().toLocaleDateString() } : {}),
            }
          : t
      ),
    });
    setEditingTask(null);
  };

  const deleteTask = (taskId: string) => {
    if (!project) return;
    updateProject({ ...project, tasks: project.tasks.filter((t) => t.id !== taskId) });
  };

  const handleSendReminder = (task: ProjectTask) => {
    const assignee = participants.find((u) => u.id === task.assigneeId);
    const dueText = task.dueDate ? ` (due: ${task.dueDate})` : "";
    const msg = `📋 Reminder: "${task.title}" assigned to ${assignee?.name || "someone"}${dueText} — Status: ${statusConfig[task.status].label}`;
    onSendReminder?.(msg);
  };

  const taskCounts = project
    ? {
        all: project.tasks.length,
        todo: project.tasks.filter((t) => t.status === "todo").length,
        in_progress: project.tasks.filter((t) => t.status === "in_progress").length,
        done: project.tasks.filter((t) => t.status === "done").length,
      }
    : { all: 0, todo: 0, in_progress: 0, done: 0 };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-2xl animate-scale-in overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
              <FolderKanban className="h-4.5 w-4.5 text-primary" />
            </div>
            <h2 className="text-base font-semibold text-foreground">Projects</h2>
          </div>
          <div className="flex items-center gap-1">
            {/* Tab switcher */}
            <div className="flex bg-muted rounded-lg p-0.5 mr-2">
              <button
                onClick={() => setActiveTab("tasks")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                  activeTab === "tasks" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                Tasks
              </button>
              <button
                onClick={() => setActiveTab("calendar")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1",
                  activeTab === "calendar" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                <CalendarDays className="h-3 w-3" />
                Calendar
              </button>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {activeTab === "calendar" ? (
          <div className="flex-1 overflow-hidden p-4">
            <TaskCalendar
              projects={projects}
              onTaskClick={(task, projectId) => {
                setSelectedProject(projectId);
                setEditingTask(task);
                setActiveTab("tasks");
              }}
            />
          </div>
        ) : (
          <>
            {/* Project selector */}
            <div className="px-5 py-3 border-b border-border flex items-center gap-2 flex-wrap">
              {projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedProject(p.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                    selectedProject === p.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  {p.name}
                </button>
              ))}
              <button
                onClick={() => setShowCreateProject(true)}
                className="px-3 py-1.5 rounded-full text-xs font-medium border border-dashed border-muted-foreground/30 text-muted-foreground hover:border-primary hover:text-primary transition-colors flex items-center gap-1"
              >
                <Plus className="h-3 w-3" />
                New
              </button>
            </div>

            {/* Content */}
            {project ? (
              <div className="flex-1 overflow-hidden flex flex-col">
                {/* Project info + filter */}
                <div className="px-5 py-3 flex items-center justify-between">
                  <div>
                    {project.description && (
                      <p className="text-xs text-muted-foreground">{project.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {(["all", "todo", "in_progress", "done"] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setFilter(s)}
                        className={cn(
                          "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors",
                          filter === s ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
                        )}
                      >
                        {s === "all" ? "All" : statusConfig[s].label} ({taskCounts[s]})
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tasks */}
                <div className="flex-1 overflow-y-auto scrollbar-thin px-5 pb-4 space-y-2">
                  {filteredTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      participants={participants}
                      onStatusChange={(status) => updateTask(task.id, { status })}
                      onReassign={(assigneeId) => updateTask(task.id, { assigneeId })}
                      onEdit={() => setEditingTask(task)}
                      onDelete={() => deleteTask(task.id)}
                      onReminder={() => handleSendReminder(task)}
                    />
                  ))}
                  {filteredTasks.length === 0 && (
                    <div className="text-center py-10 text-muted-foreground">
                      <p className="text-sm">No tasks {filter !== "all" ? `with status "${statusConfig[filter as TaskStatus]?.label}"` : "yet"}</p>
                    </div>
                  )}
                </div>

                {/* Add task button */}
                <div className="px-5 py-3 border-t border-border">
                  <button
                    onClick={() => setShowCreateTask(true)}
                    className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
                  >
                    + Add Task
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center py-16 text-muted-foreground">
                <div className="text-center">
                  <FolderKanban className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm font-medium">No projects yet</p>
                  <p className="text-xs mt-1">Create a project to start tracking tasks</p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create project dialog */}
      {showCreateProject && (
        <CreateProjectDialog onClose={() => setShowCreateProject(false)} onCreated={addProject} />
      )}

      {/* Create task dialog */}
      {showCreateTask && project && (
        <CreateTaskDialog
          participants={participants}
          onClose={() => setShowCreateTask(false)}
          onCreated={addTask}
        />
      )}

      {/* Edit task dialog */}
      {editingTask && project && (
        <EditTaskDialog
          task={editingTask}
          participants={participants}
          onClose={() => setEditingTask(null)}
          onSave={(updates) => updateTask(editingTask.id, updates)}
        />
      )}
    </div>
  );
}

// --- Task Card ---
function TaskCard({
  task,
  participants,
  onStatusChange,
  onReassign,
  onEdit,
  onDelete,
  onReminder,
}: {
  task: ProjectTask;
  participants: User[];
  onStatusChange: (status: TaskStatus) => void;
  onReassign: (userId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onReminder: () => void;
}) {
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showReassignMenu, setShowReassignMenu] = useState(false);
  const assignee = participants.find((u) => u.id === task.assigneeId);
  const StatusIcon = statusConfig[task.status].icon;
  const prio = priorityConfig[task.priority];

  const isOverdue = task.dueDate && task.status !== "done" && task.dueDate < new Date().toISOString().split("T")[0];

  return (
    <div className="rounded-xl border border-border bg-card p-3.5 hover:shadow-sm transition-shadow group">
      <div className="flex items-start gap-3">
        {/* Status button */}
        <div className="relative">
          <button
            onClick={() => setShowStatusMenu(!showStatusMenu)}
            className={cn("mt-0.5 transition-colors", statusConfig[task.status].color)}
          >
            <StatusIcon className="h-5 w-5" />
          </button>
          {showStatusMenu && (
            <div className="absolute top-full left-0 mt-1 bg-card rounded-lg shadow-lg border border-border py-1 z-10 w-36 animate-scale-in">
              {(["todo", "in_progress", "done"] as const).map((s) => {
                const cfg = statusConfig[s];
                const Icon = cfg.icon;
                return (
                  <button
                    key={s}
                    onClick={() => { onStatusChange(s); setShowStatusMenu(false); }}
                    className={cn(
                      "w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted transition-colors",
                      task.status === s && "bg-muted/50 font-medium"
                    )}
                  >
                    <Icon className={cn("h-3.5 w-3.5", cfg.color)} />
                    {cfg.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <button onClick={onEdit} className="text-sm font-medium text-foreground hover:text-primary transition-colors text-left truncate">
              {task.title}
            </button>
            <span className={cn("text-[10px] font-medium px-1.5 py-0.5 rounded-full flex-shrink-0", prio.color, prio.bg)}>
              {prio.label}
            </span>
          </div>
          {task.description && (
            <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{task.description}</p>
          )}

          {/* Due date & attachments indicators */}
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {task.dueDate && (
              <span className={cn(
                "text-[10px] font-medium px-1.5 py-0.5 rounded-full flex items-center gap-1",
                isOverdue ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
              )}>
                <CalendarDays className="h-2.5 w-2.5" />
                {task.dueDate}
                {isOverdue && " (overdue)"}
              </span>
            )}
            {task.attachments && task.attachments.length > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground flex items-center gap-1">
                <Paperclip className="h-2.5 w-2.5" />
                {task.attachments.length} file{task.attachments.length > 1 ? "s" : ""}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between">
            {/* Assignee */}
            <div className="relative">
              <button
                onClick={() => setShowReassignMenu(!showReassignMenu)}
                className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
              >
                <ChatAvatar name={assignee?.name || "?"} size="xs" />
                <span className="truncate max-w-[100px]">{assignee?.name || "Unassigned"}</span>
                <ArrowRightLeft className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
              {showReassignMenu && (
                <div className="absolute bottom-full left-0 mb-1 bg-card rounded-lg shadow-lg border border-border py-1 z-10 w-48 max-h-48 overflow-y-auto animate-scale-in">
                  <div className="px-3 py-1.5 border-b border-border/50">
                    <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Reassign to</span>
                  </div>
                  {participants.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => { onReassign(u.id); setShowReassignMenu(false); }}
                      className={cn(
                        "w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted transition-colors",
                        task.assigneeId === u.id && "bg-muted/50 font-medium"
                      )}
                    >
                      <ChatAvatar name={u.name} size="xs" online={u.online} />
                      <span className="truncate">{u.id === "me" ? "You" : u.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60">
              {task.completedAt && <span>✓ {task.completedAt}</span>}
              <span>{task.createdAt}</span>
              <button
                onClick={onReminder}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-primary/10 hover:text-primary transition-all"
                title="Send reminder to chat"
              >
                <Bell className="h-3 w-3" />
              </button>
              <button
                onClick={onDelete}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/10 hover:text-destructive transition-all"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Create Project Dialog ---
function CreateProjectDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string, desc: string) => void }) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-sm animate-scale-in overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">New Project</h3>
        </div>
        <div className="p-5 space-y-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 50))}
            placeholder="Project name"
            className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40"
            autoFocus
            maxLength={50}
          />
          <textarea
            value={desc}
            onChange={(e) => setDesc(e.target.value.slice(0, 200))}
            placeholder="Description (optional)"
            rows={2}
            className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40 resize-none"
            maxLength={200}
          />
        </div>
        <div className="px-5 py-3 border-t border-border flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-lg transition-colors">Cancel</button>
          <button
            onClick={() => name.trim() && onCreated(name.trim(), desc.trim())}
            disabled={!name.trim()}
            className={cn(
              "px-5 py-2 text-sm font-semibold rounded-lg transition-all",
              name.trim() ? "bg-primary text-primary-foreground hover:opacity-90 active:scale-95" : "bg-muted text-muted-foreground cursor-not-allowed"
            )}
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Create Task Dialog ---
function CreateTaskDialog({
  participants,
  onClose,
  onCreated,
}: {
  participants: User[];
  onClose: () => void;
  onCreated: (title: string, desc: string, assigneeId: string, priority: TaskPriority, dueDate?: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [assigneeId, setAssigneeId] = useState("me");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-sm animate-scale-in overflow-hidden max-h-[80vh] flex flex-col">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">New Task</h3>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto scrollbar-thin">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 100))}
            placeholder="Task title"
            className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40"
            autoFocus
            maxLength={100}
          />
          <textarea
            value={desc}
            onChange={(e) => setDesc(e.target.value.slice(0, 300))}
            placeholder="Description (optional)"
            rows={2}
            className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40 resize-none"
            maxLength={300}
          />

          {/* Due date */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          {/* Assignee */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Assign to</label>
            <div className="flex flex-wrap gap-1.5">
              {participants.map((u) => (
                <button
                  key={u.id}
                  onClick={() => setAssigneeId(u.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs transition-colors",
                    assigneeId === u.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  <ChatAvatar name={u.name} size="xs" />
                  {u.id === "me" ? "You" : u.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Priority */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Priority</label>
            <div className="flex gap-1.5">
              {(["low", "medium", "high"] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPriority(p)}
                  className={cn(
                    "flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                    priority === p
                      ? cn(priorityConfig[p].bg, priorityConfig[p].color, "ring-1 ring-current/20")
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  <Flag className="h-3 w-3" />
                  {priorityConfig[p].label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-border flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-lg transition-colors">Cancel</button>
          <button
            onClick={() => title.trim() && onCreated(title.trim(), desc.trim(), assigneeId, priority, dueDate || undefined)}
            disabled={!title.trim()}
            className={cn(
              "px-5 py-2 text-sm font-semibold rounded-lg transition-all",
              title.trim() ? "bg-primary text-primary-foreground hover:opacity-90 active:scale-95" : "bg-muted text-muted-foreground cursor-not-allowed"
            )}
          >
            Create Task
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Edit Task Dialog ---
function EditTaskDialog({
  task,
  participants,
  onClose,
  onSave,
}: {
  task: ProjectTask;
  participants: User[];
  onClose: () => void;
  onSave: (updates: Partial<ProjectTask>) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [desc, setDesc] = useState(task.description || "");
  const [assigneeId, setAssigneeId] = useState(task.assigneeId);
  const [priority, setPriority] = useState(task.priority);
  const [status, setStatus] = useState(task.status);
  const [dueDate, setDueDate] = useState(task.dueDate || "");
  const [attachments, setAttachments] = useState<TaskAttachment[]>(task.attachments || []);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkName, setLinkName] = useState("");
  const [showAddLink, setShowAddLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file) => {
      const attachment: TaskAttachment = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "file",
        name: file.name,
        url: URL.createObjectURL(file),
        size: file.size < 1024 * 1024 ? `${(file.size / 1024).toFixed(0)} KB` : `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      };
      setAttachments((prev) => [...prev, attachment]);
    });
    e.target.value = "";
  };

  const addLink = () => {
    if (!linkUrl.trim()) return;
    const attachment: TaskAttachment = {
      id: `att-${Date.now()}`,
      type: "link",
      name: linkName.trim() || linkUrl.trim(),
      url: linkUrl.trim().startsWith("http") ? linkUrl.trim() : `https://${linkUrl.trim()}`,
    };
    setAttachments((prev) => [...prev, attachment]);
    setLinkUrl("");
    setLinkName("");
    setShowAddLink(false);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-md animate-scale-in overflow-hidden max-h-[85vh] flex flex-col">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">Edit Task</h3>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto scrollbar-thin flex-1">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 100))}
            className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground outline-none focus:ring-1 focus:ring-primary/40"
            maxLength={100}
          />
          <textarea
            value={desc}
            onChange={(e) => setDesc(e.target.value.slice(0, 300))}
            placeholder="Description"
            rows={2}
            className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40 resize-none"
            maxLength={300}
          />

          {/* Due date */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          {/* Status */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Status</label>
            <div className="flex gap-1.5">
              {(["todo", "in_progress", "done"] as const).map((s) => {
                const cfg = statusConfig[s];
                const Icon = cfg.icon;
                return (
                  <button
                    key={s}
                    onClick={() => setStatus(s)}
                    className={cn(
                      "flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium transition-colors",
                      status === s ? "bg-primary/10 text-primary ring-1 ring-primary/20" : "bg-muted text-muted-foreground hover:bg-muted/80"
                    )}
                  >
                    <Icon className={cn("h-3 w-3", status === s ? "text-primary" : cfg.color)} />
                    {cfg.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Assignee */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Assign to</label>
            <div className="flex flex-wrap gap-1.5">
              {participants.map((u) => (
                <button
                  key={u.id}
                  onClick={() => setAssigneeId(u.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs transition-colors",
                    assigneeId === u.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  <ChatAvatar name={u.name} size="xs" />
                  {u.id === "me" ? "You" : u.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Priority */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Priority</label>
            <div className="flex gap-1.5">
              {(["low", "medium", "high"] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPriority(p)}
                  className={cn(
                    "flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                    priority === p
                      ? cn(priorityConfig[p].bg, priorityConfig[p].color, "ring-1 ring-current/20")
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  <Flag className="h-3 w-3" />
                  {priorityConfig[p].label}
                </button>
              ))}
            </div>
          </div>

          {/* Attachments */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">Attachments</label>
            
            {/* Existing attachments */}
            {attachments.length > 0 && (
              <div className="space-y-1.5 mb-2">
                {attachments.map((att) => (
                  <div key={att.id} className="flex items-center gap-2 px-3 py-2 bg-muted rounded-lg group/att">
                    {att.type === "file" ? (
                      <FileText className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      {att.type === "link" ? (
                        <a href={att.url} target="_blank" rel="noopener noreferrer" className="text-xs text-accent hover:underline truncate block">
                          {att.name}
                        </a>
                      ) : (
                        <span className="text-xs text-foreground truncate block">{att.name}</span>
                      )}
                      {att.size && <span className="text-[10px] text-muted-foreground">{att.size}</span>}
                    </div>
                    <button
                      onClick={() => removeAttachment(att.id)}
                      className="opacity-0 group-hover/att:opacity-100 p-0.5 rounded hover:bg-destructive/10 hover:text-destructive transition-all"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add attachment buttons */}
            <div className="flex gap-2">
              <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileUpload} />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Upload className="h-3 w-3" />
                Upload File
              </button>
              <button
                onClick={() => setShowAddLink(!showAddLink)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Link2 className="h-3 w-3" />
                Add Link
              </button>
            </div>

            {/* Add link form */}
            {showAddLink && (
              <div className="mt-2 space-y-1.5">
                <input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-muted rounded-lg text-xs text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40"
                  autoFocus
                />
                <input
                  value={linkName}
                  onChange={(e) => setLinkName(e.target.value)}
                  placeholder="Link label (optional)"
                  className="w-full px-3 py-2 bg-muted rounded-lg text-xs text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40"
                />
                <button
                  onClick={addLink}
                  disabled={!linkUrl.trim()}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                    linkUrl.trim() ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground cursor-not-allowed"
                  )}
                >
                  Add
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="px-5 py-3 border-t border-border flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-lg transition-colors">Cancel</button>
          <button
            onClick={() =>
              title.trim() &&
              onSave({ title: title.trim(), description: desc.trim(), assigneeId, priority, status, dueDate: dueDate || undefined, attachments })
            }
            disabled={!title.trim()}
            className={cn(
              "px-5 py-2 text-sm font-semibold rounded-lg transition-all",
              title.trim() ? "bg-primary text-primary-foreground hover:opacity-90 active:scale-95" : "bg-muted text-muted-foreground cursor-not-allowed"
            )}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
