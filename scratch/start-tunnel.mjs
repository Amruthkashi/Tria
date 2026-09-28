import ngrok from '@expo/ngrok';

async function startTunnel() {
  try {
    const url = await ngrok.connect({
      addr: 5013,
      proto: 'http',
    });
    console.log('NGROK_TUNNEL_URL=' + url);
    // Keep process alive
    setInterval(() => {}, 1000 * 60 * 60);
  } catch (err) {
    console.error('Failed to start ngrok:', err);
  }
}

startTunnel();
