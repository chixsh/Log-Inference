import struct,sys,datetime
def parse(path,out):
    d=open(path,'rb').read();i=0;n=0;bad=0
    fo=open(out,'w')
    while i<len(d)-16:
        if d[i:i+4]!=b'DLT\x01':
            j=d.find(b'DLT\x01',i+1); bad+=1
            if j<0:break
            i=j;continue
        sec,usec=struct.unpack('<II',d[i+4:i+12]); ecu=d[i+12:i+16]
        h=i+16; htyp=d[h]; ln=struct.unpack('>H',d[h+2:h+4])[0]
        msg=d[h:h+ln]; p=4
        if htyp&0x04:p+=4
        seid=None;tm=None
        if htyp&0x08: seid=struct.unpack('>I',msg[p:p+4])[0];p+=4
        if htyp&0x10: tm=struct.unpack('>I',msg[p:p+4])[0];p+=4
        apid=ctid='';verbose=False;noar=0;mtype=0
        if htyp&0x01:
            msin=msg[p];noar=msg[p+1];apid=msg[p+2:p+6].rstrip(b'\0').decode('latin1');ctid=msg[p+6:p+10].rstrip(b'\0').decode('latin1');p+=10
            verbose=msin&1; lvl=(msin>>4)&0xf
        else: lvl=0
        be=bool(htyp&0x02); E='>' if be else '<'
        args=[]
        pl=msg[p:]
        try:
            if verbose:
                q=0
                for _ in range(noar):
                    ti=struct.unpack(E+'I',pl[q:q+4])[0];q+=4
                    tyl=ti&0xf
                    if ti&0x800: # VARI
                        pass
                    if ti&0x200: # STRG
                        sl=struct.unpack(E+'H',pl[q:q+2])[0];q+=2
                        if ti&0x800:
                            nl=struct.unpack(E+'H',pl[q:q+2])[0];q+=2+nl
                        s=pl[q:q+sl].rstrip(b'\0');q+=sl
                        args.append(s.decode('utf8','replace'))
                    elif ti&0x400: # RAWD
                        sl=struct.unpack(E+'H',pl[q:q+2])[0];q+=2
                        args.append('raw:'+pl[q:q+sl].hex());q+=sl
                    elif ti&0x10: # BOOL
                        args.append(str(bool(pl[q])));q+=1
                    elif ti&0x60:
                        sz=1<<(tyl-1)
                        signed=bool(ti&0x20)
                        if ti&0x800:
                            nl=struct.unpack(E+'H',pl[q:q+2])[0];q+=2
                            if True: pass
                        f={1:'b',2:'h',4:'i',8:'q'}[sz]
                        if not signed:f=f.upper()
                        v=struct.unpack(E+f,pl[q:q+sz])[0];q+=sz
                        if ti&0x18000 == 0x10000: args.append(hex(v))
                        else: args.append(str(v))
                    elif ti&0x80: # FLOA
                        sz=1<<(tyl-1); v=struct.unpack(E+{4:'f',8:'d'}[sz],pl[q:q+sz])[0];q+=sz;args.append('%g'%v)
                    else:
                        args.append('?ti=%x'%ti);break
            else:
                args.append('nv:'+pl.hex()[:200])
        except Exception as e:
            args.append('!ERR')
        ts=datetime.datetime.utcfromtimestamp(sec).strftime('%Y-%m-%d %H:%M:%S')+'.%06dZ'%usec
        up='%.4f'%(tm/10000) if tm is not None else '-'
        fo.write(f"{n}\t{ts}\t{up}\t{seid}\t{apid}\t{ctid}\t{lvl}\t"+' '.join(a.replace('\n','\\n') for a in args)+"\n")
        n+=1;i=h+ln
    print(path,n,'resync',bad)
for k in sys.argv[1:]:
    parse(f'/workspace/ota-log-blind1/{k}.log',f'/workspace/ota-log-blind1/full/{k}.txt')
