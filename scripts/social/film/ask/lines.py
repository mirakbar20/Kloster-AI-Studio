exec(open('en_lines.py').read().split("T={")[0])
T={'a':'You only asked a question. ... So why did your code change?','b':'In Kloster A.I. Studio, Ask means ask.','c':'Attach a file, and ask about it.','d':'You get an answer.','e':'And nothing changes. ... Your code stays as it was.'}
for seed in (6,7):
    torch.manual_seed(seed); w,sr=m.generate_voice_clone(text=list(T.values()),language=['English']*5,voice_clone_prompt=p,max_new_tokens=75)
    for k,y in zip(T,w): sf.write(f'k{seed}_{k}.wav',y,sr)
    print('ok',seed,flush=True)
