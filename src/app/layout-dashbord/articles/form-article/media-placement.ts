/**
 * Lets the writer pick an inserted image or video, then align it (float
 * left/right, centered as a block, or back to plain inline flow) and resize
 * it by dragging a handle — the same free-form placement a page builder gives
 * you, without teaching Quill a custom blot.
 *
 * Quill's own `text-change` detection is a MutationObserver on the editor
 * root, so directly mutating a media element's `style` (this is plain DOM,
 * not a Quill API call) is picked up as a user edit like any other keystroke
 * and flows into the bound form control on its own — see form-article.ts.
 *
 * The toolbar and resize handle are rendered as siblings of the editor inside
 * `.rich-editor-wrap` (already `position: relative`), never inside
 * `.ql-editor` itself, so they can never end up saved as part of the article
 * body.
 */

type MediaEl = HTMLImageElement | HTMLVideoElement;

const MIN_WIDTH = 80;

/**
 * Quill's built-in "video" format only understands YouTube/Vimeo-style
 * `<iframe>` embeds (see quill/formats/video.js — its tagName is IFRAME).
 * Pasting a real `<video src="...">` tag through it matches nothing in
 * Quill's clipboard registry and is silently dropped. This registers a
 * replacement "video" blot backed by an actual `<video>` element, so an
 * uploaded file round-trips through the editor like any other embed —
 * selectable, draggable, and (via `format()`) resizable the same way the
 * built-in image blot already is.
 *
 * Registration is global (`Quill.register`, on the shared registry) and
 * idempotent, so it is safe to call from every `onEditorInit`.
 */
export function registerVideoBlot(Quill: any): void {
    if (Quill.imports?.['formats/video']?.__isFileVideoBlot) return;

    const BlockEmbed = Quill.import('blots/block/embed');

    class FileVideo extends BlockEmbed {
        static blotName = 'video';
        static className = 'ql-video';
        static tagName = 'VIDEO';
        static __isFileVideoBlot = true;

        static create(value: string) {
            const node: HTMLVideoElement = super.create(value);
            node.setAttribute('controls', '');
            node.setAttribute('draggable', 'true');
            if (typeof value === 'string') node.setAttribute('src', value);
            return node;
        }

        static formats(domNode: HTMLVideoElement) {
            const formats: Record<string, string> = {};
            if (domNode.hasAttribute('width')) formats['width'] = domNode.getAttribute('width')!;
            if (domNode.hasAttribute('height')) formats['height'] = domNode.getAttribute('height')!;
            return formats;
        }

        static value(domNode: HTMLVideoElement) {
            return domNode.getAttribute('src');
        }

        format(name: string, value: any) {
            const domNode: HTMLVideoElement = (this as any).domNode;
            if (name === 'width' || name === 'height') {
                if (value) domNode.setAttribute(name, value);
                else domNode.removeAttribute(name);
            } else {
                super.format(name, value);
            }
        }
    }

    Quill.register(FileVideo, true);
}

export class MediaPlacementController {
    private selected: MediaEl | null = null;
    private toolbar: HTMLDivElement | null = null;
    private handle: HTMLDivElement | null = null;

    private readonly onRootClick = (event: MouseEvent) => {
        const target = event.target as HTMLElement;
        if (target && (target.tagName === "IMG" || target.tagName === "VIDEO")) {
            this.select(target as MediaEl);
        } else {
            this.deselect();
        }
    };

    private readonly onOutsideMouseDown = (event: MouseEvent) => {
        const target = event.target as Node;
        if (this.container.contains(target) || this.toolbar?.contains(target) || this.handle?.contains(target)) {
            return;
        }
        this.deselect();
    };

    private readonly onWindowChange = () => this.reposition();

    constructor(
        private quill: any,
        /** The `.rich-editor-wrap` element — positioned host for the overlay. */
        private container: HTMLElement,
    ) {
        this.quill.root.addEventListener("click", this.onRootClick);
        document.addEventListener("mousedown", this.onOutsideMouseDown, true);
        window.addEventListener("resize", this.onWindowChange);
        this.quill.on("text-change", this.onWindowChange);
        this.quill.root.parentElement?.addEventListener("scroll", this.onWindowChange);
    }

    destroy() {
        this.quill.root.removeEventListener("click", this.onRootClick);
        document.removeEventListener("mousedown", this.onOutsideMouseDown, true);
        window.removeEventListener("resize", this.onWindowChange);
        this.quill.off("text-change", this.onWindowChange);
        this.quill.root.parentElement?.removeEventListener("scroll", this.onWindowChange);
        this.deselect();
    }

    private select(el: MediaEl) {
        this.selected = el;
        if (!this.toolbar) this.toolbar = this.buildToolbar();
        if (!this.handle) this.handle = this.buildHandle();
        this.container.appendChild(this.toolbar);
        this.container.appendChild(this.handle);
        this.reposition();
    }

    private deselect() {
        this.selected = null;
        this.toolbar?.remove();
        this.handle?.remove();
    }

    private reposition() {
        if (!this.selected || !this.toolbar || !this.handle) return;
        const hostRect = this.container.getBoundingClientRect();
        const rect = this.selected.getBoundingClientRect();
        const top = rect.top - hostRect.top + this.container.scrollTop;
        const left = rect.left - hostRect.left + this.container.scrollLeft;

        this.toolbar.style.top = `${Math.max(0, top - 40)}px`;
        this.toolbar.style.left = `${left}px`;

        this.handle.style.top = `${top + rect.height - 8}px`;
        this.handle.style.left = `${left + rect.width - 8}px`;
    }

    private setAlign(align: "left" | "center" | "right" | "none") {
        const el = this.selected;
        if (!el) return;
        el.style.float = "";
        el.style.display = "";
        el.style.margin = "";
        if (align === "left") {
            el.style.float = "left";
            el.style.margin = "0.25rem 1.25rem 0.75rem 0";
        } else if (align === "right") {
            el.style.float = "right";
            el.style.margin = "0.25rem 0 0.75rem 1.25rem";
        } else if (align === "center") {
            el.style.display = "block";
            el.style.margin = "1rem auto";
        }
        // 'none' just clears everything above — back to plain inline flow.
        this.reposition();
    }

    private remove() {
        this.selected?.remove();
        this.deselect();
    }

    private buildToolbar(): HTMLDivElement {
        const bar = document.createElement("div");
        bar.className = "media-placement-toolbar";
        bar.addEventListener("mousedown", (e) => e.preventDefault()); // keep the media selected

        const button = (icon: string, title: string, onClick: () => void) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.title = title;
            btn.innerHTML = `<i class="fa-solid ${icon}"></i>`;
            btn.addEventListener("click", onClick);
            bar.appendChild(btn);
            return btn;
        };

        button("fa-align-left", "محاذاة لليسار مع التفاف النص", () => this.setAlign("left"));
        button("fa-align-center", "توسيط", () => this.setAlign("center"));
        button("fa-align-right", "محاذاة لليمين مع التفاف النص", () => this.setAlign("right"));
        button("fa-align-justify", "إلغاء المحاذاة", () => this.setAlign("none"));
        button("fa-trash", "حذف", () => this.remove());

        return bar;
    }

    private buildHandle(): HTMLDivElement {
        const handle = document.createElement("div");
        handle.className = "media-placement-handle";
        handle.addEventListener("mousedown", (event) => this.onResizeStart(event));
        return handle;
    }

    private onResizeStart(event: MouseEvent) {
        const el = this.selected;
        if (!el) return;
        event.preventDefault();
        event.stopPropagation();

        const startX = event.clientX;
        const startWidth = el.getBoundingClientRect().width;
        const maxWidth = this.container.getBoundingClientRect().width;

        // Sizing lives entirely in `style.width` — clear the legacy HTML
        // attributes so nothing fights the value being dragged in.
        el.removeAttribute("width");
        el.removeAttribute("height");
        el.style.height = "auto";

        const onMove = (moveEvent: MouseEvent) => {
            const delta = moveEvent.clientX - startX;
            const width = Math.min(maxWidth, Math.max(MIN_WIDTH, startWidth + delta));
            el.style.width = `${Math.round(width)}px`;
            this.reposition();
        };
        const onUp = () => {
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
        };
        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
    }
}
