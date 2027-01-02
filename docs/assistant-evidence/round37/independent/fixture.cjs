'use strict';
// Synthetic, solely for print isolation/layout checks.
const digits=(n,l=3)=>String(n).padStart(l,'0');
const rec=n=>'研究记录采用统一的测量方案，先逐页核对段落与符号，再比较不同记录之间的边界是否完整。'+` S${digits(n)}Q `;
const para=Array.from({length:87},(_,i)=>rec(i)).join('');
const tag=i=>'fragment'+digits(i)+'tail';
const line=i=>`L${digits(i)}A  record_${digits(i)} = stage(${digits(i)}, '校对')  # L${digits(i)}Z`;
const code=Array.from({length:94},(_,i)=>line(i));
code.splice(21,0,'WCODESTART'+Array.from({length:27},(_,i)=>tag(i)).join('')+'WCODEEND');
const term=i=>'m_{'+digits(i)+'}';
const formula='u_{900}='+Array.from({length:43},(_,i)=>term(i)).join('+')+'+z_{799}';
const cols=Array.from({length:13},(_,i)=>'列'+digits(i,2));
const matrix=Array.from({length:5},(_,r)=>'| '+Array.from({length:13},(_,c)=>'V'+digits(r,2)+digits(c,2)+'X').join(' | ')+' |').join('\n');
const table='| '+cols.join(' | ')+' |\n| '+cols.map(()=>':--').join(' | ')+' |\n'+matrix;
const longTable='| 编号 | 校验读数 | 备注 |\n| --- | --- | --- |\n'+Array.from({length:52},(_,r)=>'| R'+digits(r)+'K | '+(r+0.25).toFixed(2)+' | 合成资料已核对 E'+digits(r)+'K |').join('\n');
const body=['## 一、核对起点','STARTMARK37 独立审稿使用合成记录。短式 $q=2v$ 与句子同行。',para,'## 二、运行记录','```python\n'+code.join('\n')+'\n```','## 三、公式与表格','$$\n'+formula+'\n$$',table,'## 四、多页观测',longTable,'## 五、结论','![缺图占位 MISSINGALT37](https://synthetic.invalid/forbidden-image37.png)','ENDMARK37 尾段完成。'].join('\n\n');
const title='午夜采样：合成审阅稿', summary='合成摘要 SUM37。', category='审稿练习', privateWord='PRIVATE_SENTINEL_37', historyWord='HISTORY_SENTINEL_37', twinWord='TWIN_SENTINEL_37', staleWord='PERSISTED_SENTINEL_37';
module.exports={digits,tag,line,formula,body,title,summary,category,privateWord,historyWord,twinWord,staleWord};
