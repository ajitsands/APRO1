import storage from './storage';
import api from './api';

export interface SyncItem {
    id: string;
    type: 'attendance' | 'appointment';
    data: any;
    photoUri: string;
    voiceUri?: string;
    timestamp: number;
    retryCount: number;
}

class SyncService {
    private queueKey = 'sync_queue';
    private isSyncing = false;

    /**
     * Add an item to the synchronization queue
     */
    async addToQueue(item: Omit<SyncItem, 'id' | 'timestamp' | 'retryCount'>) {
        const queue = await this.getQueue();
        const newItem: SyncItem = {
            ...item,
            id: Math.random().toString(36).substr(2, 9),
            timestamp: Date.now(),
            retryCount: 0
        };
        queue.push(newItem);
        await storage.setItem(this.queueKey, JSON.stringify(queue));
        
        // Trigger sync immediately in background
        this.sync();
        return newItem.id;
    }

    async getQueue(): Promise<SyncItem[]> {
        const data = await storage.getItem(this.queueKey);
        return data ? JSON.parse(data) : [];
    }

    /**
     * Attempt to sync all items in the queue
     */
    async sync() {
        if (this.isSyncing) return;
        this.isSyncing = true;

        try {
            const queue = await this.getQueue();
            if (queue.length === 0) {
                this.isSyncing = false;
                return;
            }

            console.log(`Syncing ${queue.length} items...`);
            const remaining: SyncItem[] = [];

            for (const item of queue) {
                const success = await this.uploadItem(item);
                if (!success) {
                    item.retryCount++;
                    // Only keep if under retry limit (e.g., 5 times)
                    if (item.retryCount < 5) {
                        remaining.push(item);
                    } else {
                        console.error(`Giving up on sync item ${item.id} after 5 attempts`);
                    }
                }
            }

            await storage.setItem(this.queueKey, JSON.stringify(remaining));
        } catch (e) {
            console.error('Sync failed', e);
        } finally {
            this.isSyncing = false;
        }
    }

    private async uploadItem(item: SyncItem): Promise<boolean> {
        try {
            const formData = new FormData();
            
            // Rebuild Data
            Object.keys(item.data).forEach(key => {
                formData.append(key, item.data[key]);
            });

            // Re-attach Photo
            if (item.photoUri) {
                const filename = item.photoUri.split('/').pop();
                const match = /\.(\w+)$/.exec(filename!);
                const type = match ? `image/${match[1]}` : `image`;
                formData.append('photo', { uri: item.photoUri, name: filename, type: type } as any);
            }

            // Re-attach Voice if exists (for appointments)
            if (item.voiceUri) {
                const voiceName = `sync_voice_${Date.now()}.m4a`;
                formData.append('voice_note', { uri: item.voiceUri, name: voiceName, type: 'audio/m4a' } as any);
            }

            const endpoint = item.type === 'attendance' ? '/sync_attendance.php' : '/complete_appointment.php';
            const apiUrl = `${api.defaults.baseURL}${endpoint}`;

            console.log(`Uploading ${item.type} attempt ${item.retryCount + 1}...`);
            const response = await fetch(apiUrl, {
                method: 'POST',
                body: formData,
                headers: { 'Accept': 'application/json' },
            });

            const result = await response.json();
            return result.status === 'success';
        } catch (e) {
            console.warn(`Upload failed for item ${item.id}`, e);
            return false;
        }
    }
}

export default new SyncService();
