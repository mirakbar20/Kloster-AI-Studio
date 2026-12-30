exec(open('en_lines.py').read().split("T={")[0])
T={'a':'The AI gave you a link. ... Where does it really go?','b':'The button says docs. ... The address says something else.','c':'Kloster A.I. Studio shows you the whole address first.','d':'Then it asks you.','e':"Not sure? ... Don't open it."}
for seed in (6,7):
    torch.manual_seed(seed); w,sr=m.generate_voice_clone(text=list(T.values()),language=['English']*5,voice_clone_prompt=p,max_new_tokens=75)
    for k,y in zip(T,w): sf.write(f'l{seed}_{k}.wav',y,sr)
    print('ok',seed,flush=True)
