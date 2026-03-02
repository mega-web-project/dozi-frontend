import { X, Download } from "lucide-react";

interface ImagePreviewProps {
  imageUrl: string;
  onClose: () => void;
}

export function ImagePreview({ imageUrl, onClose }: ImagePreviewProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-background/90 backdrop-blur-sm flex items-center justify-center"
      onClick={onClose}
    >
      <div className="absolute top-4 right-4 flex gap-2">
        <a
          href={imageUrl}
          download
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="p-2 rounded-full bg-card/80 text-foreground hover:bg-card transition-colors"
        >
          <Download className="h-5 w-5" />
        </a>
        <button
          onClick={onClose}
          className="p-2 rounded-full bg-card/80 text-foreground hover:bg-card transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <img
        src={imageUrl}
        alt="Preview"
        className="max-w-[90vw] max-h-[85vh] object-contain rounded-lg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}
