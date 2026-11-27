import 'server-only';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { AccessError } from '@/lib/security/access';

// SHA-256 of the complete clamav.crt in the official signed ClamAV 1.5.5 macOS package.
// Copy only the pinned root into a private directory so sibling certificates cannot extend trust.
const rootDigest = '60200e4b4b1b1b7257bb4550487aeb142034341f3300a8526e77a3134a940e9d';
const failed = () => new AccessError(503, 'MEDICAL_SCANNER_UNAVAILABLE');
const maxAgeSeconds = 3 * 24 * 3600;
let scanning = false;

async function copyRegular(source: string, target: string, maxBytes: number) {
  const info = await lstat(source);
  if (!info.isFile() || info.size < 1 || info.size > maxBytes) throw failed();
  await copyFile(source, target, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
}

async function snapshotArchive(source: string, destination: string, name: 'daily'|'main') {
  const filename = name+'.cvd';
  const local = join(destination,filename);
  await copyRegular(join(source,filename),local,384*1024*1024);
  const file = await open(local,'r');
  const header = Buffer.alloc(512);
  try {
    if ((await file.read(header,0,header.length,0)).bytesRead !== header.length) throw failed();
  } finally { await file.close(); }
  const fields = header.toString('ascii').trim().split(':');
  if (fields.length!==9 || fields[0]!=='ClamAV-VDB' || !/^\d{1,10}$/.test(fields[2]) ||
      !/^[1-9]\d{0,9}$/.test(fields[3]) || !/^\d{10}$/.test(fields[8])) throw failed();
  const age = Date.now()/1000 - Number(fields[8]);
  if (age < 0 || (name==='daily' && age > maxAgeSeconds)) throw failed();
  const signature = `${name}-${fields[2]}.cvd.sign`;
  await copyRegular(join(source,signature),join(destination,signature),1024*1024);
}

function scanSnapshot(binary: string, data: string, certificates: string, bytes: Uint8Array) {
  return new Promise<'clean'|'quarantined'>((resolve,reject)=>{
    // FIPS limits require detached signatures. Only the copied main/daily CVDs and
    // their signatures are present. ClamAV authenticates the exact archives it loads.
    const args = ['--no-summary','--official-db-only=yes','--fips-limits','--fail-if-cvd-older-than=3',
      '--cvdcertsdir='+certificates,'--database='+data,'-'];
    const child = spawn(binary,args,{shell:false,env:{PATH:'/usr/bin:/bin',LC_ALL:'C',NODE_ENV:'development'},
      stdio:['pipe','ignore','ignore'],timeout:30_000,killSignal:'SIGKILL'});
    child.once('error',()=>reject(failed()));
    child.stdin.on('error',()=>reject(failed()));
    child.once('close',code=>{
      if (code===0) resolve('clean');
      else if (code===1) resolve('quarantined');
      else reject(failed());
    });
    child.stdin.end(bytes);
  });
}

export async function scanMedicalBytes(bytes: Uint8Array): Promise<'clean'|'quarantined'> {
  const binary = process.env.MEDICAL_DISPOSABLE_CLAMSCAN;
  const db = process.env.MEDICAL_DISPOSABLE_CLAMAV_DB_DIR;
  const ca = process.env.MEDICAL_DISPOSABLE_CLAMAV_CA_FILE;
  if (!binary || !isAbsolute(binary) || !db || !isAbsolute(db) || !ca || !isAbsolute(ca)) throw failed();
  if (scanning) throw new AccessError(503,'MEDICAL_SCANNER_BUSY');
  scanning = true;
  let directory: string | undefined;
  try {
    directory = await mkdtemp(join(tmpdir(),'pl-medical-scan-'));
    const data = join(directory,'db'), certs = join(directory,'certs');
    await mkdir(data,{mode:0o700}); await mkdir(certs,{mode:0o700});
    const info = await lstat(ca);
    if (!info.isFile() || info.size>16384) throw failed();
    const certificate = await readFile(ca);
    if (createHash('sha256').update(certificate).digest('hex')!==rootDigest) throw failed();
    await writeFile(join(certs,'clamav.crt'),certificate,{mode:0o600,flag:'wx'});
    await snapshotArchive(db,data,'daily');
    await snapshotArchive(db,data,'main');
    return await scanSnapshot(binary,data,certs,bytes);
  } catch { throw failed(); }
  finally {
    try { if (directory) await rm(directory,{recursive:true,force:true}); }
    finally { scanning = false; }
  }
}
