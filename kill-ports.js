const { execSync } = require('child_process');

function killPort(port) {
    try {
        console.log(`Looking for process on port ${port}...`);
        // Use netstat to find PID on Windows
        const output = execSync(`netstat -ano | findstr :${port}`).toString();
        const lines = output.trim().split('\n');

        const pidsToKill = new Set();
        for (const line of lines) {
            const parts = line.trim().split(/\s+/);
            if (parts.length >= 5) {
                const pid = parts[parts.length - 1];
                if (pid && pid !== '0') {
                    pidsToKill.add(pid);
                }
            }
        }

        if (pidsToKill.size === 0) {
            console.log(`No processes found on port ${port}.`);
            return;
        }

        for (const pid of pidsToKill) {
            console.log(`Killing PID ${pid} listening on port ${port}`);
            try {
                execSync(`taskkill /F /PID ${pid}`);
                console.log(`Successfully killed PID ${pid}`);
            } catch (kErr) {
                console.error(`Failed to kill PID ${pid}: ${kErr.message}`);
            }
        }
    } catch (e) {
        console.log(`No matching connections on port ${port}.`);
    }
}

killPort(3001);
killPort(3002);
console.log("Cleanup complete.");
