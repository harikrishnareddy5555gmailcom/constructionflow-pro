import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/DataTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Plus, Calendar, Image as ImageIcon, ChevronLeft, ChevronRight } from "lucide-react";

const mockWorkLogs = [
  {
    id: 1, project: "Highway Bridge Section A", date: "2025-06-02",
    description: "Foundation excavation completed for block C. Soil testing done.", status: "Approved",
    images: [
      "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1590479773265-7464e5d48118?w=400&h=300&fit=crop",
    ],
  },
  {
    id: 2, project: "Highway Bridge Section A", date: "2025-06-01",
    description: "Concrete pouring for pillars P1-P4. Curing started.", status: "Approved",
    images: [
      "https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1517089596392-fb9a9033e05b?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=400&h=300&fit=crop",
    ],
  },
  {
    id: 3, project: "Commercial Complex Phase 2", date: "2025-06-02",
    description: "Second floor slab reinforcement binding completed.", status: "Pending",
    images: [
      "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1590479773265-7464e5d48118?w=400&h=300&fit=crop",
    ],
  },
  {
    id: 4, project: "Flyover Construction", date: "2025-06-01",
    description: "Pier cap construction started on pier P12.", status: "Pending",
    images: [
      "https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1517089596392-fb9a9033e05b?w=400&h=300&fit=crop",
      "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400&h=300&fit=crop",
    ],
  },
  {
    id: 5, project: "Commercial Complex Phase 2", date: "2025-05-31",
    description: "Plumbing rough-in for floors 1-2 completed.", status: "Rejected",
    images: [
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=400&h=300&fit=crop",
    ],
  },
];

export default function WorkLogsPage() {
  const [selectedImages, setSelectedImages] = useState<string[] | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);

  const openGallery = (images: string[], startIdx = 0) => {
    setSelectedImages(images);
    setCurrentIdx(startIdx);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Work Logs" description="Daily work progress entries">
        <Button><Plus className="w-4 h-4 mr-1" /> Add Work Log</Button>
      </PageHeader>

      <div className="space-y-4">
        {mockWorkLogs.map((log) => (
          <Card key={log.id} className="animate-fade-in">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-primary">{log.project}</span>
                    <StatusBadge status={log.status} />
                  </div>
                  <p className="text-sm">{log.description}</p>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{log.date}</span>
                    <Badge variant="outline" className="text-xs">
                      <ImageIcon className="w-3 h-3 mr-1" /> {log.images.length} photos
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Image Thumbnails */}
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {log.images.map((img, idx) => (
                  <div
                    key={idx}
                    className="aspect-square rounded-lg overflow-hidden cursor-pointer border border-border hover:border-primary/50 transition-colors"
                    onClick={() => openGallery(log.images, idx)}
                  >
                    <img
                      src={img}
                      alt={`${log.project} - ${log.date} - Photo ${idx + 1}`}
                      className="w-full h-full object-cover hover:scale-105 transition-transform"
                      loading="lazy"
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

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
              <div className="flex justify-center gap-2">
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
