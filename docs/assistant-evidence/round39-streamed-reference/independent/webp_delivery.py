"""Secondary probe only: system libwebp 8-bit RGB decoding (not Edge or a screenshot)."""
import ctypes as C, ctypes.util as U, json, hashlib, pathlib, sys
lib=C.CDLL(U.find_library('webp'))
ip=C.POINTER(C.c_int)
def bind(name,r,*a):
 f=getattr(lib,name); f.argtypes=a; f.restype=r;return f
get=bind('WebPGetDecoderVersion',C.c_int)
whole=bind('WebPDecodeRGB',C.c_void_p,C.c_void_p,C.c_size_t,ip,ip)
free=bind('WebPFree',None,C.c_void_p)
new=bind('WebPINewRGB',C.c_void_p,C.c_int,C.c_void_p,C.c_size_t,C.c_int)
append=bind('WebPIAppend',C.c_int,C.c_void_p,C.c_void_p,C.c_size_t)
buf=bind('WebPIDecGetRGB',C.c_void_p,C.c_void_p,ip,ip,ip,ip)
close=bind('WebPIDelete',None,C.c_void_p)
for name in ('night','sakura'):
 b=(pathlib.Path(sys.argv[1])/'dist'/'wallpapers'/f'{name}.webp').read_bytes()
 w,h=C.c_int(),C.c_int(); xp=whole(b,len(b),C.byref(w),C.byref(h));assert xp and w.value>0 and h.value>0
 wh=(w.value,h.value);expected=C.string_at(xp,wh[0]*wh[1]*3);free(xp)
 for chunk in (1,4093,16384,65536,len(b)):
  d=new(0,None,0,0);assert d
  try:
   for k in range(0,len(b),chunk):
    seg=b[k:k+chunk];ret=append(d,seg,len(seg));assert ret in (0,5)
   assert ret==0
   y,w,h,s=(C.c_int() for _ in range(4));xp=buf(d,C.byref(y),C.byref(w),C.byref(h),C.byref(s))
   assert xp and y.value==h.value==wh[1] and w.value==wh[0] and s.value>=w.value*3
   delivered=b''.join(C.string_at(xp+i*s.value,wh[0]*3) for i in range(wh[1]))
   assert delivered==expected
   print(json.dumps({'image':name,'systemLibWebP':hex(get()),'containerSHA256':hashlib.sha256(b).hexdigest(),'size':wh,'feedChunk':chunk,'rgbSHA256':hashlib.sha256(delivered).hexdigest(),'differentRGBBytes':0}))
  finally:close(d)
