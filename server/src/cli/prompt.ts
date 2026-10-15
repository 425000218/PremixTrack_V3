// Hỏi mật khẩu ở terminal không hiện chữ (chép từ PremixTrack-FE server/src/cli/cliSupport.ts, hàm promptHidden).
// Khi stdin không phải terminal (ống dẫn, test tự động): đọc từng dòng. Mật khẩu không đi qua tham số, file, log.

let pipedBuffer = '';

export function promptHidden(question: string): Promise<string> {
  const stdin = process.stdin;
  process.stdout.write(question);
  if (!stdin.isTTY) {
    // Giữ phần còn dư giữa các lần hỏi: nhiều dòng có thể đến trong cùng một khối dữ liệu.
    return new Promise((resolve, reject) => {
      const takeLine = () => {
        const nl = pipedBuffer.indexOf('\n');
        if (nl < 0) return false;
        const line = pipedBuffer.slice(0, nl).replace(/\r$/, '');
        pipedBuffer = pipedBuffer.slice(nl + 1);
        process.stdout.write('\n');
        resolve(line);
        return true;
      };
      if (takeLine()) return;
      const cleanup = () => {
        stdin.off('data', onData);
        stdin.off('end', onEnd);
        stdin.pause();
      };
      const onData = (chunk: Buffer) => {
        pipedBuffer += chunk.toString('utf8');
        if (takeLine()) cleanup();
      };
      const onEnd = () => {
        cleanup();
        if (pipedBuffer.length > 0) {
          const line = pipedBuffer.replace(/\r?\n?$/, '');
          pipedBuffer = '';
          process.stdout.write('\n');
          resolve(line);
        } else reject(new Error('Không nhận được mật khẩu'));
      };
      stdin.on('data', onData);
      stdin.on('end', onEnd);
      stdin.resume();
    });
  }
  return new Promise((resolve, reject) => {
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    const onData = (chunk: Buffer) => {
      for (const ch of chunk.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stdin.off('data', onData);
          reject(new Error('Đã hủy'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}
