exec(open('en_lines.py').read().split("T={")[0])
T={'a':'Your key is in your code. ... And you just pushed it.','b':'In a public repo, anyone can use it.','c':"Kloster A.I. Studio keeps your key in your system's password vault.",'d':'Not in your project.','e':'Your code goes out. ... The key stays home.'}
for seed in (6,7):
    torch.manual_seed(seed); w,sr=m.generate_voice_clone(text=list(T.values()),language=['English']*5,voice_clone_prompt=p,max_new_tokens=75)
    for k,y in zip(T,w): sf.write(f'y{seed}_{k}.wav',y,sr)
    print('ok',seed,flush=True)
