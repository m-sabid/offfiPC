// ============================================
// FLOATING MODAL SYSTEM
// ============================================

class FloatingModal {
    constructor(title = 'Order Manager', width = 520, height = 750) {
        this.title = title;
        this.width = width;
        this.height = height;
        this.isDragging = false;
        this.dragOffsetX = 0;
        this.dragOffsetY = 0;
        this.modal = null;
        this.isVisible = false;
    }

    create() {
        if (this.modal && document.body.contains(this.modal)) {
            this.show();
            return this.modal;
        }

        // Create modal container
        const modal = document.createElement('div');
        modal.id = 'acl-floating-modal';
        modal.style.cssText = `
            position: fixed;
            top: 50px;
            right: 20px;
            width: ${this.width}px;
            height: ${this.height}px;
            background: white;
            border-radius: 12px;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
            z-index: 999999;
            display: flex;
            flex-direction: column;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            color: #1f2937;
        `;

        // Header (draggable)
        const header = document.createElement('div');
        header.style.cssText = `
            background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
            color: white;
            padding: 16px;
            border-radius: 12px 12px 0 0;
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: move;
            user-select: none;
        `;
        
        const titleEl = document.createElement('div');
        titleEl.style.cssText = `
            font-weight: 600;
            font-size: 14px;
        `;
        titleEl.textContent = this.title;

        const closeBtn = document.createElement('button');
        closeBtn.innerHTML = '✕';
        closeBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.2);
            border: none;
            color: white;
            width: 32px;
            height: 32px;
            border-radius: 50%;
            cursor: pointer;
            font-size: 16px;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.3s;
        `;
        closeBtn.onmouseover = () => closeBtn.style.background = 'rgba(255, 255, 255, 0.3)';
        closeBtn.onmouseout = () => closeBtn.style.background = 'rgba(255, 255, 255, 0.2)';
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            this.close();
        };

        header.appendChild(titleEl);
        header.appendChild(closeBtn);

        // Content area (scrollable)
        const content = document.createElement('div');
        content.id = 'acl-modal-content';
        content.style.cssText = `
            flex: 1;
            overflow-y: auto;
            padding: 16px;
            background: white;
        `;

        modal.appendChild(header);
        modal.appendChild(content);

        // Make header draggable
        header.addEventListener('mousedown', (e) => this.startDrag(e, modal));

        document.body.appendChild(modal);
        this.modal = modal;
        this.isVisible = true;

        return modal;
    }

    startDrag(e, modal) {
        if (e.target.tagName === 'BUTTON') return;
        
        this.isDragging = true;
        const rect = modal.getBoundingClientRect();
        this.dragOffsetX = e.clientX - rect.left;
        this.dragOffsetY = e.clientY - rect.top;

        const onMouseMove = (moveEvent) => {
            if (!this.isDragging) return;
            
            const newX = moveEvent.clientX - this.dragOffsetX;
            const newY = moveEvent.clientY - this.dragOffsetY;
            
            modal.style.left = newX + 'px';
            modal.style.top = newY + 'px';
            modal.style.right = 'auto';
        };

        const onMouseUp = () => {
            this.isDragging = false;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    show() {
        if (this.modal) {
            this.modal.style.display = 'flex';
            this.isVisible = true;
        }
    }

    hide() {
        if (this.modal) {
            this.modal.style.display = 'none';
            this.isVisible = false;
        }
    }

    close() {
        if (this.modal && this.modal.parentNode) {
            this.modal.parentNode.removeChild(this.modal);
            this.modal = null;
            this.isVisible = false;
        }
    }

    setContent(htmlContent) {
        if (this.modal) {
            const contentArea = this.modal.querySelector('#acl-modal-content');
            if (contentArea) {
                contentArea.innerHTML = htmlContent;
            }
        }
    }

    isOpen() {
        return this.isVisible && this.modal && document.body.contains(this.modal);
    }
}
