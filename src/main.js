import { appController } from './controllers/AppController.js';
import { botController } from './controllers/BotController.js';
import { scannerController } from './controllers/ScannerController.js';

async function bootstrap() {
    try {
        console.log('[MVC Bootstrap] Starting PumpScan Pro...');
        
        // Initialize App Ledger & DB
        await appController.init();
        
        // Initialize Bots & Scanners
        botController.init();
        scannerController.init();

        console.log('[MVC Bootstrap] PumpScan Pro running successfully!');
    } catch (e) {
        console.error('[MVC Bootstrap] Critical Initialization Error:', e);
    }
}

document.addEventListener('DOMContentLoaded', bootstrap);
