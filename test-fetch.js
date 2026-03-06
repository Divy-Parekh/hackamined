async function testUrl(url) {
    try {
        console.log(`Testing ${url}...`);
        const res = await fetch(url);
        console.log(`✅ Success for ${url} - Status: ${res.status}`);
    } catch (e) {
        console.error(`❌ Failed for ${url} - ${e.message}`);
    }
}

async function main() {
    await testUrl('http://127.0.0.1:3001/');
    await testUrl('http://localhost:3001/');
    await testUrl('http://[::1]:3001/');
}

main();
