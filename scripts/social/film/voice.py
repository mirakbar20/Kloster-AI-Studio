# Free voice on this machine: Supertonic 3 (MIT), Russian and 30 more languages.
import sherpa_onnx as s, soundfile as sf, sys, numpy as np, os
M='m/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/'
T=s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(num_threads=4,supertonic=s.OfflineTtsSupertonicModelConfig(duration_predictor=M+'duration_predictor.int8.onnx',text_encoder=M+'text_encoder.int8.onnx',vector_estimator=M+'vector_estimator.int8.onnx',vocoder=M+'vocoder.int8.onnx',tts_json=M+'tts.json',unicode_indexer=M+'unicode_indexer.bin',voice_style=M+'voice.bin'))))
def say(text,sid,speed=1.0,steps=16):
    g=s.GenerationConfig(); g.sid=sid; g.speed=speed; g.num_steps=steps; g.extra={'lang':'ru'}
    a=T.generate(text,g); return np.array(a.samples),a.sample_rate

import json
from scipy.signal import resample_poly
def trim(x,sr):
    e=np.where(abs(x)>.003)[0]; return x[max(0,e[0]-int(.02*sr)):e[-1]+int(.12*sr)]
def up(x,n): return resample_poly(x,100,int(100*n))   # raise pitch and speed by n
D={}
for k,txt,sid,sp,p in [
 ('n1','Ты попросил нейросеть поправить одну строчку.',8,1.0,1),
 ('b1','Сейчас сделаю!',1,.95,1.18),('b2','Готово!',1,.9,1.18),
 ('n2','Знакомо?',8,.95,1),
 ('n3','Клостер работает иначе. Сначала он показывает правку.',8,1.0,1),
 ('k1','Оставить?',3,.85,1.12),
 ('n4','И по умолчанию ничего не меняет, пока ты не скажешь: да.',8,1.0,1),
 ('n5','Клостер Эй-Ай Студио. Искусственный интеллект предлагает.',8,1.0,1),('n6','Решаешь ты.',8,.92,1)]:
    x,sr=say(txt,sid,sp,24); x=trim(x,sr); x=up(x,p) if p!=1 else x; x=x/abs(x).max()*.9; sf.write(f'l_{k}.wav',x,sr); D[k]=round(len(x)/sr,2); print(k,D[k])
json.dump(D,open('dur.json','w'))
