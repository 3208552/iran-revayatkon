const net = require('node:net');

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const [proxyHost, proxyPortRaw, targetHost, targetPortRaw] = process.argv.slice(2);
const proxyPort = Number(proxyPortRaw);
const targetPort = Number(targetPortRaw);

if (!proxyHost || Number.isNaN(proxyPort) || !targetHost || Number.isNaN(targetPort)) {
  fail(
    'usage: node deploy/socks-proxy-stdio.js <proxyHost> <proxyPort> <targetHost> <targetPort>',
  );
}

const socket = net.connect({ host: proxyHost, port: proxyPort });
let stage = 'auth';
let buffer = Buffer.alloc(0);

socket.setTimeout(15000);

function parseSocksReplyLength(data) {
  if (data.length < 5) {
    return null;
  }

  const atyp = data[3];
  if (atyp === 0x01) {
    return 10;
  }
  if (atyp === 0x04) {
    return 22;
  }
  if (atyp === 0x03) {
    return data.length >= 5 ? 7 + data[4] : null;
  }
  return null;
}

function startPiping(extraData) {
  stage = 'stream';
  process.stdin.pipe(socket);
  socket.pipe(process.stdout);
  if (extraData?.length) {
    process.stdout.write(extraData);
  }
}

socket.on('connect', () => {
  socket.write(Buffer.from([0x05, 0x01, 0x00]));
});

socket.on('data', (chunk) => {
  if (stage === 'stream') {
    return;
  }

  buffer = Buffer.concat([buffer, chunk]);

  if (stage === 'auth') {
    if (buffer.length < 2) {
      return;
    }
    if (buffer[0] !== 0x05 || buffer[1] !== 0x00) {
      fail(`SOCKS authentication failed: ${buffer.toString('hex')}`);
    }

    buffer = buffer.subarray(2);
    stage = 'connect';

    const hostBuffer = Buffer.from(targetHost, 'utf8');
    const request = Buffer.alloc(7 + hostBuffer.length);
    request[0] = 0x05;
    request[1] = 0x01;
    request[2] = 0x00;
    request[3] = 0x03;
    request[4] = hostBuffer.length;
    hostBuffer.copy(request, 5);
    request.writeUInt16BE(targetPort, 5 + hostBuffer.length);
    socket.write(request);
  }

  if (stage === 'connect') {
    const replyLength = parseSocksReplyLength(buffer);
    if (!replyLength || buffer.length < replyLength) {
      return;
    }
    if (buffer[0] !== 0x05 || buffer[1] !== 0x00) {
      fail(`SOCKS connect failed: ${buffer.toString('hex')}`);
    }

    const extraData = buffer.subarray(replyLength);
    buffer = Buffer.alloc(0);
    startPiping(extraData);
  }
});

socket.on('timeout', () => {
  fail('SOCKS bridge timeout');
});

socket.on('error', (error) => {
  fail(`SOCKS bridge error: ${error.message}`);
});

socket.on('close', () => {
  process.exit(0);
});
