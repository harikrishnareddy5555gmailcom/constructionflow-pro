import { useState, useEffect, useRef } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Calendar, Image as ImageIcon, ChevronLeft, ChevronRight, Check, X, Upload, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Tables } from "@/integrations/supabase/types";
import { useAuth } from "@/components/AuthProvider";

type WorkLog = Tables<"work_logs"> & {
  images: Tables<"work_log_images">[];
  projectName?: string;
};

export default function WorkLogsPage() {
  const { canAdmin, canEdit, role, accessibleProjects } = useAuth();
  const [workLogs, setWorkLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImages, setSelectedImages] = useState<string[] | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadLogId, setUploadLogId] = useState<string | null>(null);

  const [newProjectId, setNewProjectId] = useState("");
  const [newDate, setNewDate] = useState(new Date().toISOString().split("T")[0]);
  const [newDescription, setNewDescription] = useState("");

  const fetchData = async () => {
    setLoading(true);
    const [{ data: logs }, { data: images }, { data: proj }] = await Promise.all([
      supabase.from("work_logs").select("*").order("date", { ascending: false }),
      supabase.from("work_log_images").select("*"),
      supabase.from("projects").select("id, name"),
    ]);

    // Filter projects by access
    let filteredProjects = proj || [];
    if (role !== "admin") {
      filteredProjects = filteredProjects.filter(p => accessibleProjects.includes(p.id));
    }
    setProjects(filteredProjects);

    const imagesByLog = (images || []).reduce<Record<string, Tables<"work_log_images">[]>>((acc, img) => {
      (acc[img.work_log_id] = acc[img.work_log_id] || []).push(img);
      return acc;
    }, {});

    let enriched = (logs || []).map(l => ({
      ...l,
      images: imagesByLog[l.id] || [],
      projectName: (proj || []).find(p => p.id === l.project_id)?.name || "No Project",
    }));

    // Filter work logs by accessible projects for non-admin
    if (role !== "admin") {
      enriched = enriched.filter(l => l.project_id && accessibleProjects.includes(l.project_id));
    }

    setWorkLogs(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [accessibleProjects, role]);

  const handleAdd = async () => {
    if (!newDescription) { toast.error("Enter description"); return; }
    if (!newProjectId) { toast.error("Select a project"); return; }
    const { error } = await supabase.from("work_logs").insert({
      project_id: newProjectId || null,
      date: newDate,
      description: newDescription,
      status: "Pending",
    });
    if (error) { toast.error("Failed to add work log"); return; }
    toast.success("Work log added");
    setAddOpen(false);
    setNewDescription("");
    fetchData();
  };

  // Admin and Manager can approve/reject
  const handleStatusChange = async (logId: string, newStatus: string) => {
    const { error } = await supabase.from("work_logs").update({ status: newStatus }).eq("id", logId);
    if (error) { toast.error("Failed to update status"); return; }
    toast.success(`Work log ${newStatus.toLowerCase()}`);
    fetchData();
  };

  // Admin can delete work logs
  const handleDelete = async (logId: string) => {
    // Delete images first
    await supabase.from("work_log_images").delete().eq("work_log_id", logId);
    const { error } = await supabase.from("work_logs").delete().eq("id", logId);
    if (error) { toast.error("Failed to delete work log"); return; }
    toast.success("Work log deleted");
    fetchData();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !uploadLogId) return;
    setUploading(true);
    const files = Array.from(e.target.files);
    
    for (const file of files) {
      const ext = file.name.split(".").pop();
      const filePath = `${uploadLogId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      
      const { error: uploadError } = await supabase.storage
        .from("work-log-images")
        .upload(filePath, file);
      
      if (uploadError) {
        toast.error(`Failed to upload ${file.name}`);
        continue;
      }
      
      const { data: { publicUrl } } = supabase.storage
        .from("work-log-images")
        .getPublicUrl(filePath);
      
      await supabase.from("work_log_images").insert({
        work_log_id: uploadLogId,
        image_url: publicUrl,
        caption: file.name,
      });
    }
    
    setUploading(false);
    setUploadLogId(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    toast.success(`${files.length} image(s) uploaded`);
    fetchData();
  };

  const triggerUpload = (logId: string) => {
    setUploadLogId(logId);
    setTimeout(() => fileInputRef.current?.click(), 100);
  };

  const openGallery = (images: string[], startIdx = 0) => {
    setSelectedImages(images);
    setCurrentIdx(startIdx);
  };

  // All roles can add work logs and upload images
  const canAddWorkLog = true;
  // Admin and Manager can approve/reject
  const canApprove = role === "admin" || role === "manager";

  return (
    <div className="space-y-6">
      <PageHeader title="Work Logs" description="Daily work progress entries">
        {canAddWorkLog && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" /> Add Work Log</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add Work Log</DialogTitle></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label>Project</Label>
                <Select value={newProjectId} onValueChange={setNewProjectId}>
                  <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent>
                    {projects.map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input type="date" value={newDate} onChange={e => setNewDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea placeholder="Work done today..." value={newDescription} onChange={e => setNewDescription(e.target.value)} />
              </div>
              <Button className="w-full" onClick={handleAdd}>Add Work Log</Button>
            </div>
          </DialogContent>
        </Dialog>
        )}
      </PageHeader>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleImageUpload}
      />

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading...</p>
      ) : workLogs.length === 0 ? (
        <p className="text-center text-muted-foreground py-8">No work logs yet. Add your first entry above.</p>
      ) : (
        <div className="space-y-4">
          {workLogs.map((log) => (
            <Card key={log.id} className="animate-fade-in">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-primary">{log.projectName}</span>
                      <StatusBadge status={log.status || "Pending"} />
                    </div>
                    <p className="text-sm">{log.description}</p>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{log.date}</span>
                      {log.images.length > 0 && (
                        <Badge variant="outline" className="text-xs">
                          <ImageIcon className="w-3 h-3 mr-1" /> {log.images.length} photos
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {/* All roles can upload images */}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Upload images"
                      disabled={uploading}
                      onClick={() => triggerUpload(log.id)}
                    >
                      <Upload className="w-4 h-4" />
                    </Button>
                    {/* Admin + Manager can approve/reject */}
                    {canApprove && log.status === "Pending" && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-success hover:text-success hover:bg-success/10"
                          title="Approve"
                          onClick={() => handleStatusChange(log.id, "Approved")}
                        >
                          <Check className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                          title="Reject"
                          onClick={() => handleStatusChange(log.id, "Rejected")}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </>
                    )}
                    {/* Admin can delete */}
                    {canAdmin && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        title="Delete"
                        onClick={() => handleDelete(log.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>

                {log.images.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {log.images.map((img, idx) => (
                      <div
                        key={img.id}
                        className="aspect-square rounded-lg overflow-hidden cursor-pointer border border-border hover:border-primary/50 transition-colors"
                        onClick={() => openGallery(log.images.map(i => i.image_url), idx)}
                      >
                        <img
                          src={img.image_url}
                          alt={img.caption || `Photo ${idx + 1}`}
                          className="w-full h-full object-cover hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Image Gallery Dialog */}
      <Dialog open={!!selectedImages} onOpenChange={(o) => !o && setSelectedImages(null)}>
        <DialogContent className="max-w-3xl p-2 sm:p-4">
          {selectedImages && (
            <div className="space-y-3">
              <div className="relative">
                <img
                  src={selectedImages[currentIdx]}
                  alt={`Photo ${currentIdx + 1} of ${selectedImages.length}`}
                  className="w-full h-auto max-h-[70vh] object-contain rounded-lg"
                />
                {selectedImages.length > 1 && (
                  <>
                    <Button
                      variant="secondary"
                      size="icon"
                      className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full opacity-80 hover:opacity-100"
                      onClick={() => setCurrentIdx((currentIdx - 1 + selectedImages.length) % selectedImages.length)}
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full opacity-80 hover:opacity-100"
                      onClick={() => setCurrentIdx((currentIdx + 1) % selectedImages.length)}
                    >
                      <ChevronRight className="w-5 h-5" />
                    </Button>
                  </>
                )}
              </div>
              <div className="flex justify-center gap-2 flex-wrap">
                {selectedImages.map((img, idx) => (
                  <div
                    key={idx}
                    className={`w-12 h-12 rounded-md overflow-hidden cursor-pointer border-2 transition-colors ${
                      idx === currentIdx ? "border-primary" : "border-transparent opacity-60 hover:opacity-100"
                    }`}
                    onClick={() => setCurrentIdx(idx)}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
              <p className="text-center text-xs text-muted-foreground">
                {currentIdx + 1} of {selectedImages.length}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
