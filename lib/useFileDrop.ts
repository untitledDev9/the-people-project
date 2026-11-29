"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";

/** True for files dragged in from the computer, false for dragged text, links or rows. */
const hasFiles = (t: DataTransfer | null) => Boolean(t?.types.includes("Files"));

/** Makes one box accept dropped files. Spread `dropProps` on it; `over` is true while files hover. */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    dropProps: {
      onDragOver(e: DragEvent) {
        if (!hasFiles(e.dataTransfer)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setOver(true);
      },
      onDragLeave(e: DragEvent) {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop(e: DragEvent) {
        if (!hasFiles(e.dataTransfer)) return;
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFiles(files);
      },
    },
  };
}

/** Accepts files dropped anywhere in the window. Returns true while files are being dragged over it. */
export function useWindowFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const callback = useRef(onFiles);
  callback.current = onFiles;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onOver = (e: globalThis.DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "copy";
      setOver(true);
      // "dragover" repeats while files are over the window, so silence means they left.
      clearTimeout(timer);
      timer = setTimeout(() => setOver(false), 200);
    };
    const onDrop = (e: globalThis.DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      clearTimeout(timer);
      setOver(false);
      const files = Array.from(e.dataTransfer!.files);
      if (files.length) callback.current(files);
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  return over;
}

/** Stops the browser from opening (and leaving the page for) a file dropped outside a drop box. */
export function useBlockStrayFileDrops() {
  useEffect(() => {
    const onOver = (e: globalThis.DragEvent) => {
      if (!hasFiles(e.dataTransfer) || e.defaultPrevented) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "none";
    };
    const onDrop = (e: globalThis.DragEvent) => {
      if (hasFiles(e.dataTransfer)) e.preventDefault();
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, []);
}
