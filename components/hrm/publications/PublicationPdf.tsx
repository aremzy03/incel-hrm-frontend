"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { fetchPublicationOriginal } from "@/lib/api/publications";

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

type PdfViewport = { width: number; height: number };

type PdfPage = {
  getViewport: (options: { scale: number }) => PdfViewport;
  render: (options: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfViewport;
  }) => { promise: Promise<void> };
};

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy?: () => Promise<void> | void;
};

type PdfLoadingTask = {
  destroy?: () => Promise<void> | void;
  promise: Promise<PdfDocument>;
};

function releasePdf(task: PdfLoadingTask | null, doc: PdfDocument | null) {
  if (typeof task?.destroy === "function") {
    void task.destroy();
    return;
  }
  if (typeof doc?.destroy === "function") void doc.destroy();
}

type Pdfjs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (source: { data: Uint8Array }) => PdfLoadingTask;
};

// These two files are the PDF.js build in public/. The app bundle cannot load
// pdfjs-dist itself: the bundled worker never finishes opening the document.
async function loadPdfjs(): Promise<Pdfjs> {
  const importer = new Function("return import('/pdf.min.mjs')") as () => Promise<Pdfjs>;
  const pdfjs = await importer();
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

function paintPage(
  page: PdfPage,
  pageNumber: number,
  pageTotal: number,
  displayWidth: number
) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: displayWidth / base.width });
  const ratio = window.devicePixelRatio || 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width * ratio);
  canvas.height = Math.floor(viewport.height * ratio);
  canvas.style.width = `${Math.round(displayWidth)}px`;
  canvas.style.height = `${Math.round(viewport.height)}px`;
  canvas.style.display = "block";
  canvas.style.maxWidth = "none";
  canvas.style.background = "white";
  canvas.setAttribute("aria-label", `Page ${pageNumber} of ${pageTotal}`);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not draw this PDF.");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { canvas, promise: page.render({ canvasContext: context, viewport }).promise };
}

export function PublicationPdf({
  publicationId,
  footer,
}: {
  publicationId: string;
  footer?: ReactNode;
}) {
  const [zoom, setZoom] = useState<(typeof ZOOM_STEPS)[number]>(1);
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [paneWidth, setPaneWidth] = useState(0);
  const frameRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<PdfDocument | null>(null);
  const paintedRef = useRef(false);
  const zoomIndex = ZOOM_STEPS.indexOf(zoom);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const width = Math.max(160, Math.floor(node.clientWidth));
      setPaneWidth((current) => (current === width ? current : width));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    const parent = node.parentElement;
    if (parent) observer.observe(parent);
    window.addEventListener("resize", measure);
    const frame = window.requestAnimationFrame(measure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [pageCount]);

  useEffect(() => {
    let cancelled = false;
    let task: PdfLoadingTask | null = null;
    paintedRef.current = false;
    docRef.current = null;
    setZoom(1);
    setReady(false);
    setError(null);
    setPageCount(0);

    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        const blob = await fetchPublicationOriginal(publicationId);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (cancelled) return;
        task = pdfjs.getDocument({ data: bytes });
        const doc = await task.promise;
        if (cancelled) {
          releasePdf(task, doc);
          return;
        }
        docRef.current = doc;
        setReady(true);
      } catch {
        if (!cancelled) setError("Could not open this PDF.");
      }
    })();

    return () => {
      cancelled = true;
      const doc = docRef.current;
      docRef.current = null;
      releasePdf(task, doc);
    };
  }, [publicationId]);

  useEffect(() => {
    if (!ready || paneWidth <= 0) return;
    const doc = docRef.current;
    const host = document.getElementById(`publication-pdf-pages-${publicationId}`);
    if (!doc || !host) return;
    let cancelled = false;
    const progressive = !paintedRef.current;
    const target: HTMLElement = progressive ? host : document.createElement("div");

    (async () => {
      try {
        const displayWidth = Math.max(160, Math.floor(paneWidth * zoom));
        if (progressive) host.replaceChildren();
        for (let number = 1; number <= doc.numPages; number += 1) {
          if (cancelled) return;
          const page = await doc.getPage(number);
          const drawn = paintPage(page, number, doc.numPages, displayWidth);
          target.appendChild(drawn.canvas);
          await drawn.promise;
          if (cancelled) return;
          if (number === 1) {
            paintedRef.current = true;
            setPageCount(doc.numPages);
          }
        }
        if (!progressive && !cancelled) {
          host.replaceChildren(...Array.from(target.childNodes));
        }
      } catch {
        if (!cancelled) setError("Could not open this PDF.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [paneWidth, publicationId, ready, zoom]);

  const loading = !error && pageCount === 0;
  const zoomOut = zoomIndex > 0 ? ZOOM_STEPS[zoomIndex - 1] : null;
  const zoomIn =
    zoomIndex >= 0 && zoomIndex < ZOOM_STEPS.length - 1 ? ZOOM_STEPS[zoomIndex + 1] : null;

  return (
    <div className="space-y-3">
      <div className="flex w-full items-center justify-between gap-3" role="group" aria-label="Zoom">
        <p className="text-label-md text-on-surface-variant">
          Zoom
          {pageCount > 0 ? (
            <span className="ms-3 text-on-surface-variant">
              {pageCount} {pageCount === 1 ? "page" : "pages"}
            </span>
          ) : null}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 min-w-11 rounded-xl px-3"
            disabled={loading || !zoomOut}
            aria-label="Zoom out"
            onClick={() => zoomOut && setZoom(zoomOut)}
          >
            <Minus className="h-4 w-4" aria-hidden />
          </Button>
          <span className="min-w-12 text-center text-body-md tabular-nums text-on-surface">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 min-w-11 rounded-xl px-3"
            disabled={loading || !zoomIn}
            aria-label="Zoom in"
            onClick={() => zoomIn && setZoom(zoomIn)}
          >
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      {error ? (
        <p className="text-body-md text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {footer ? <div>{footer}</div> : null}

      <div ref={frameRef} className="w-full">
        {loading ? (
          <div
            className="flex min-h-72 flex-col items-center justify-center gap-3"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
            <p className="text-body-md text-on-surface-variant">Opening the PDF.</p>
          </div>
        ) : null}

        <div
          id={`publication-pdf-pages-${publicationId}`}
          className="flex w-max flex-col gap-4"
        />
      </div>
    </div>
  );
}
