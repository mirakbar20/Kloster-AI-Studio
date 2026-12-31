exec(open('en_lines.py').read().split("T={")[0])
T={'a':'The AI changed six files. ... And nothing works.','b':'Which lines do you put back?','c':'Kloster A.I. Studio can undo the whole task.','d':'Press undo. ... The files go back.','e':'And the one you fixed yourself? ... It stays.'}
for seed in (6,7):
    torch.manual_seed(seed); w,sr=m.generate_voice_clone(text=list(T.values()),language=['English']*5,voice_clone_prompt=p,max_new_tokens=75)
    for k,y in zip(T,w): sf.write(f'u{seed}_{k}.wav',y,sr)
    print('ok',seed,flush=True)
