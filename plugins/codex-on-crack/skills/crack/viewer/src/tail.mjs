import fs from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import path from 'node:path';
import {Adapter} from './adapter.mjs';
const MAX_RECORD_BYTES = 15 * 1024 * 1024;
// Index source ranges only. The original file owns all content. Two exact
// integers per slot, no payloads or additional history files.
const INDEX_BYTES = 64 * 1024;
export const SLOTS = INDEX_BYTES / (2 * Float64Array.BYTES_PER_ELEMENT);
const summary = /^\{"timestamp":"[0-9T:Z.+-]+",(?:"ordinal":\d+,)?"type":"compacted","payload":/;
export class Tail {
 constructor(file,index,details,normalized=false,authorize=null){this.normalized=normalized;this.file=path.resolve(file);this.authorize=authorize;if(!authorize){try{this.file=path.join(realpathSync.native(path.dirname(this.file)),path.basename(this.file));}catch{}}this.index=index;this.details=details;this.reset();this.status='Waiting'}
 reset(){this.adapter=new Adapter({source:`source-${this.index}`,details:this.details,normalized:this.normalized});this.offset=0;this.line=0;this.ino=null;
   this.restoredOffset = 0;
   this.ranges = null;
   this.summaryCount = 0;
   this.beginLine();
 }
 beginLine() {
   this.pending = { length: 0 };
   this.parts = [];
   this.largeSummary = false;
   this.discard = false;
 }
 get skippedCompactions() { return Math.max(0, this.summaryCount - SLOTS); }
 get historyIndex() {
   return { retained: this.summaryCount - this.skippedCompactions, older: this.skippedCompactions, capacity: SLOTS };
 }
 // Logical index zero always means newest, including after wraparound.
 summaryRange(index) {
   if (!Number.isInteger(index) || index < 0 || index >= this.historyIndex.retained) return null;
   const at = ((this.summaryCount - 1 - index) % SLOTS) * 2;
   return { offset: this.ranges[at], length: this.ranges[at + 1] };
 }
 remember(offset) {
   this.ranges ??= new Float64Array(SLOTS * 2);
   const at = (this.summaryCount++ % SLOTS) * 2;
   this.ranges[at] = offset;
   this.ranges[at + 1] = this.pending.length;
 }
 fragment(bytes, newline) {
   this.pending.length += bytes.length;
   if (!this.discard && !this.largeSummary && bytes.length) {
     this.parts.push(bytes);
     if (this.pending.length > MAX_RECORD_BYTES) {
       // Match only the native outer envelope. A nested type or a normalised
       // input cannot turn an oversized event into a compaction.
       const header = Buffer.concat(this.parts, 256).toString('utf8');
       this.largeSummary = !this.normalized && summary.test(header);
       if (!this.largeSummary) { this.discard = true; this.adapter.errors++; }
       this.parts = [];
     }
   }
   if (newline === null) return;
   this.line++;
   const start = newline - this.pending.length;
   if (this.largeSummary) this.remember(start);
   else if (!this.discard && this.pending.length) {
     const row = this.parts.length === 1 ? this.parts[0] : Buffer.concat(this.parts, this.pending.length);
     try {
       const parsed = JSON.parse(row.toString('utf8'));
       if (!this.normalized && parsed?.type === 'compacted') this.remember(start);
       this.adapter.ingest(parsed, this.line);
       this.onRecord?.(parsed);
     } catch { this.adapter.errors++; }
   }
   this.beginLine();
 }
 async poll(){
  let handle, source;
  try{
   const parent=path.dirname(this.file);
   try {
    if(realpathSync.native(parent)!==parent)throw Error('Source path changed');
   } catch (error) {
    if (!this.authorize || error.code !== 'ENOENT') throw error;
    throw Object.assign(new Error('Source parent is missing'), { code: 'source_path' });
   }
   const entry=await fs.lstat(this.file,{bigint:true});
   if(!entry.isFile()||entry.isSymbolicLink())throw Error('Not a regular source file');
   handle=await fs.open(this.file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
   let st=await handle.stat({bigint:true});
   if(!st.isFile()||st.dev!==entry.dev||st.ino!==entry.ino||realpathSync.native(parent)!==parent)throw Error('Source path changed');
   if (this.openDecoded) {
     source = handle;
     handle = this.openDecoded(st);
     if (this.revision !== handle.revision) this.reset();
     this.revision = handle.revision;
     st = handle.stat();
   }
   await this.authorize?.(handle,st,entry,this.offset);
   const size=Number(st.size);
   if(!Number.isSafeInteger(size))throw Error('Invalid source size');
   if(this.ino!==null&&(st.ino!==this.ino||size<this.offset))this.reset();this.ino=st.ino;
   // The existing source and workspace authorisation must succeed before any restore.
   if (this.checkpoint && !this.offset && !this.normalized && !this.details) {
     try { await this.checkpoint.restore(this, handle, st); } catch { /* cold start */ }
   }
   let budget=8*1024*1024;
   while(this.offset<size&&budget>0){const length=Math.min(256*1024,size-this.offset,budget);const b=Buffer.alloc(length);const {bytesRead}=await handle.read(b,0,length,this.offset);if(!bytesRead)break;this.offset+=bytesRead;budget-=bytesRead;
    const chunk = b.subarray(0, bytesRead);
    let start = 0, end;
    while ((end = chunk.indexOf(10, start)) !== -1) {
      this.fragment(chunk.subarray(start, end), this.offset - bytesRead + end);
      start = end + 1;
    }
    if (start < bytesRead) this.fragment(chunk.subarray(start), null);
   }
   this.status=this.offset<size?'Loading':'Watching';this.checkedAt=new Date().toISOString();this.error=null;
   if (this.checkpoint && this.status === 'Watching' && !this.normalized && !this.details) {
     try { await this.checkpoint.save(this, handle, st); } catch { /* a cache failure cannot hide a valid log */ }
   }
  }catch(error){this.status='Unavailable';this.error=error.code??'source_changed'}finally{await (source ?? handle)?.close()}
 }
}
