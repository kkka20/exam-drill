(function(root){
  'use strict';
  const typePattern = '单项选择题|单项选择|单选题|单选|多项选择题|多项选择|多选题|多选|判断题|判断|填空题|填空|简答题|简答|问答题|论述题|综合题|大题|主观题';
  const typeMarker = new RegExp('^[\\[【（(]\\s*(' + typePattern + ')\\s*[\\]】）)]\\s*[:：]?\\s*');
  const sectionMarker = new RegExp('^(?:[一二三四五六七八九十百]+[、.．]\\s*)?(' + typePattern + ')(?:\\s*[（(].*[）)]|\\s*[:：])?\\s*$');
  const plainTypeMarker = new RegExp('^(' + typePattern + ')\\s*[:：]\\s*');
  const numberMarker = /^(?:第\s*)?(\d{1,5})\s*(?:[.．、)）]|题\s*[:：]?)\s*/;
  const answerMarker = /^(?:【\s*(?:正确答案|参考答案|答案要点|答案)\s*】|(?:正确答案|参考答案|答案要点|答案)\s*[:：])\s*(.*)$/;
  const analysisMarker = /^(?:【\s*(?:答案解析|解析|分析|说明)\s*】|(?:答案解析|解析|分析|说明|explanation)\s*[:：])\s*(.*)$/i;
  const textValue = value => value == null ? '' : String(value).trim();
  const letters = value => {
    const valueText = textValue(value).replace(/[Ａ-Ｈａ-ｈ]/g, character => String.fromCharCode(character.charCodeAt(0)-65248)).toUpperCase();
    return /^[A-H\s,，、;；|/]+$/.test(valueText) ? [...new Set(valueText.match(/[A-H]/g) || [])].sort() : [];
  };
  function typeOf(value){
    const valueText = textValue(value);
    if(/多项|多选|multiple/i.test(valueText)) return 'multiple';
    if(/判断|judge|truefalse/i.test(valueText)) return 'judge';
    if(/填空|blank/i.test(valueText)) return 'blank';
    if(/简答|问答|short/i.test(valueText)) return 'short';
    if(/大题|论述|综合|主观|essay/i.test(valueText)) return 'essay';
    return 'single';
  }
  function judgeOf(value){
    const valueText = textValue(value);
    if(/^(?:对|正确|是|√|✓|T|true|A|1)$/i.test(valueText)) return '正确';
    if(/^(?:错|错误|不正确|不对|否|×|✗|X|F|false|B|0)$/i.test(valueText)) return '错误';
    return valueText;
  }
  function normalize(raw){
    if(!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('每道题必须是一个题目对象');
    const question = textValue(raw.question ?? raw.题干 ?? raw.题目 ?? raw.stem);
    if(!question) return null;
    let options = raw.options ?? raw.选项 ?? [];
    if(options && typeof options === 'object' && !Array.isArray(options)){
      const keys = Object.keys(options).filter(key=>/^[A-H]$/i.test(key)).sort();
      options = keys.length ? Array.from({length:keys[keys.length-1].toUpperCase().charCodeAt(0)-64}, (_,index)=>options[String.fromCharCode(65+index)] ?? options[String.fromCharCode(97+index)] ?? '') : [];
    }else if(!Array.isArray(options)) options = textValue(options).split(/[|｜;；\n]/);
    options = options.map(option=>textValue(option).replace(/^[（(]?[A-Ha-h][）)]?\s*[.．、:：)）]\s*/, ''));
    const answerRaw = raw.answer ?? raw.答案 ?? '';
    let type = typeOf(raw.type ?? raw.题型);
    const answerString = Array.isArray(answerRaw) ? answerRaw.join('|') : textValue(answerRaw);
    if(!raw.type && !raw.题型){
      if(!options.length && /^(?:正确|错误|对|错|√|×|✓|✗|true|false|T|F)$/i.test(answerString)) type = 'judge';
      else if(!options.length && /_{2,}|＿+|□/.test(question)) type = 'blank';
      else if(!options.length) type = 'short';
      else if(letters(answerString).length>1) type = 'multiple';
    }
    let answer = answerString;
    if(type==='single' || type==='multiple'){
      let selected = letters(answerString);
      if(!selected.length && answerString){
        selected = options.flatMap((option,index)=>option===answerString ? [String.fromCharCode(65+index)] : []);
        if(!selected.length){
          const prefixed=answerString.match(/^([A-H])(?:[.．、:：)）(（]|\s+)/i);
          if(prefixed) selected=[prefixed[1].toUpperCase()];
        }
      }
      answer = type==='single' ? (selected.length===1 ? selected[0] : '') : selected;
    }else if(type==='judge'){
      answer = judgeOf(answerRaw);
      options = ['正确','错误'];
    }else if(type==='blank'){
      answer = Array.isArray(answerRaw) ? answerRaw.map(textValue) : answerString.split(/\s*[|｜;；]\s*/).filter(Boolean);
    }
    return {
      id:Date.now().toString(36)+Math.random().toString(36).slice(2,10), type, question, options, answer,
      analysis:textValue(raw.analysis ?? raw.解析 ?? raw.explanation),
      ...(raw.source ? {source:textValue(raw.source)} : {})
    };
  }
  function hasAnswer(question){
    if(question.type==='single' || question.type==='multiple'){
      const selected = Array.isArray(question.answer) ? question.answer : [question.answer];
      return selected.length>0 && selected.every(key=>/^[A-H]$/.test(key) && textValue(question.options[key.charCodeAt(0)-65]));
    }
    if(question.type==='judge') return ['正确','错误'].includes(question.answer);
    if(question.type==='blank') return Array.isArray(question.answer) && question.answer.length>0 && question.answer.every(answer=>textValue(answer));
    return !!textValue(question.answer);
  }
  function issues(question){
    const warnings = [];
    if(!hasAnswer(question)) warnings.push(['short','essay'].includes(question.type) ? '缺少参考答案，请核对原文或补充' : '缺少有效答案，练习时不自动判分');
    if(['single','multiple'].includes(question.type) && (question.options.length<2 || question.options.some(option=>!option))) warnings.push('选项缺失，请核对');
    return warnings;
  }
  function parseText(input){
    let text = textValue(input).replace(/\r\n?/g,'\n').replace(/\uFEFF/g,'').replace(/\u3000/g,' ');
    const answerKeys = new Map();
    const header = [...text.matchAll(/(?:^|\n)\s*(?:参考答案|标准答案|答案汇总|答案)\s*[:：]?\s*(?=\d+[.．、)）])/g)].pop();
    if(header){
      const keyText = text.slice(header.index+header[0].length);
      const keyPattern = /(?:^|[\s，,；;])(\d+)\s*[.．、)）]\s*([A-Ha-h]+|正确|错误|对|错|√|×)(?=$|[\s，,；;])/g;
      const keyMatches = [...keyText.matchAll(keyPattern)];
      if(keyMatches.length && !/[^\s，,；;]/.test(keyText.replace(keyPattern,''))){
        for(const match of keyMatches) answerKeys.set(match[1],match[2]);
        text = text.slice(0,header.index);
      }
    }
    text = text.replace(/([^\n])\s*(【\s*(?:正确答案|参考答案|答案要点|答案|答案解析|解析|分析)\s*】|(?:正确答案|参考答案|答案要点|答案|答案解析|解析|explanation)\s*[:：])/gi, '$1\n$2');
    text = text.replace(/([^\n])\s+((?:\d{1,5})[.．、)）]\s*(?=[^\d\s]))/g,'$1\n$2');
    const output = [];
    let current = null;
    let sectionType = '';
    let part = 'question';
    const lines = text.split('\n');
    function hasQuestionDetails(lineIndex){
      const optionKeys = new Set();
      for(let nextIndex=lineIndex+1;nextIndex<lines.length;nextIndex++){
        const nextLine = lines[nextIndex].trim();
        if(!nextLine || /^[-=]{3,}$/.test(nextLine)) continue;
        if(numberMarker.test(nextLine) || sectionMarker.test(nextLine) || typeMarker.test(nextLine) || plainTypeMarker.test(nextLine)) return false;
        if(answerMarker.test(nextLine)) return true;
        if(analysisMarker.test(nextLine)) return false;
        for(const option of nextLine.matchAll(/(?:^|\s)[（(]?([A-Ha-hＡ-Ｈ])(?:\s*[.．、:：]|[)）])\s*/g)) optionKeys.add(option[1].normalize('NFKC').toUpperCase());
        if(optionKeys.has('A') && optionKeys.has('B')) return true;
      }
      return false;
    }
    function finish(discardPreamble=false){
      if(!current) return;
      if(discardPreamble && !output.length && !current.type && !current.number && !current.options.length && !current.answer){ current=null; return; }
      let questionText = current.question.trim();
      if(!current.answer && answerKeys.has(current.number)) current.answer = answerKeys.get(current.number);
      let type = current.type;
      if(!current.answer){
        const embeddedJudge=(type==='judge' || (!type && !current.options.length)) ? questionText.match(/[（(]\s*(正确|错误|对|错|√|✓|×|✗|true|false|T|F)\s*[）)]/i) : null;
        const embedded=embeddedJudge || (current.options.length ? questionText.match(/[（(]\s*([A-Ha-hＡ-Ｈａ-ｈ](?:[\s,，、]*[A-Ha-hＡ-Ｈａ-ｈ])*)\s*[）)]/) : null);
        if(embedded){
          current.answer=embedded[1];
          questionText=questionText.replace(embedded[0],'（　）');
          if(embeddedJudge) type='judge';
        }
      }
      if(type==='single' && letters(current.answer).length>1) type='multiple';
      const question = normalize({...current, type:type || undefined, question:questionText});
      if(question) output.push(question);
      current = null;
    }
    for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
      let line = lines[lineIndex].trim();
      if(!line || /^[-=]{3,}$/.test(line)) continue;
      const section = line.match(sectionMarker);
      if(section){ finish(true); sectionType=typeOf(section[1]); continue; }
      const number = line.match(numberMarker);
      const content = number ? line.slice(number[0].length) : line;
      const marker = content.match(typeMarker);
      const plainType = marker ? null : content.match(plainTypeMarker);
      const subjective = current && (['short','essay'].includes(current.type) || (!current.type && !current.options.length));
      if(subjective && (part==='answer' || part==='analysis') && number && !marker && !plainType && !/^第\s*\d+\s*题/.test(line) && !hasQuestionDetails(lineIndex)){
        current[part]+=(current[part]?'\n':'')+line;
        continue;
      }
      line=content;
      if(number || marker || plainType){
        finish(true);
        const explicit = marker || plainType;
        current={question:'', type:explicit ? typeOf(explicit[1]) : sectionType, options:[], answer:'', analysis:'', number:number ? number[1] : ''};
        if(explicit) line=line.slice(explicit[0].length);
        part='question';
      }
      const answer = line.match(answerMarker);
      const analysis = line.match(analysisMarker);
      if(!current){
        if(answer || analysis) continue;
        current={question:'',type:sectionType,options:[],answer:'',analysis:'',number:''};
      }
      if(answer){ current.answer=answer[1]; part='answer'; continue; }
      if(analysis){ current.analysis=analysis[1]; part='analysis'; continue; }
      if(part==='answer' || part==='analysis'){
        current[part]+=(current[part]?'\n':'')+line;
        continue;
      }
      const optionRegex = /(?:^|\s)[（(]?([A-Ha-hＡ-Ｈ])(?:\s*[.．、:：]|[)）])\s*/g;
      const optionMatches = [...line.matchAll(optionRegex)].filter(match=>!((number || marker || plainType) && match.index===0 && /^[（(]/.test(match[0])));
      if(!optionMatches.length && current.question){
        const bareOption=line.match(/^([A-HＡ-Ｈ])(?=[\u3400-\u9fff])/);
        if(bareOption && bareOption[1].normalize('NFKC').charCodeAt(0)-65===current.options.length) optionMatches.push(bareOption);
      }
      if(optionMatches.length){
        const stem = line.slice(0,optionMatches[0].index).trim();
        if(stem) current.question+=(current.question?'\n':'')+stem;
        optionMatches.forEach((match,index)=>{
          const key=match[1].normalize('NFKC').toUpperCase().charCodeAt(0)-65;
          while(current.options.length<=key) current.options.push('');
          current.options[key]=line.slice(match.index+match[0].length,optionMatches[index+1]?.index ?? line.length).trim();
        });
        part='options';
      }else if(part==='options' && current.options.length){
        current.options[current.options.length-1]+='\n'+line;
      }else current.question+=(current.question?'\n':'')+line;
    }
    finish();
    return output;
  }
  function csvRows(input){
    const text=textValue(input).replace(/^\uFEFF/,'');
    const firstLine=text.split(/\r?\n/)[0];
    const delimiter=firstLine.includes('\t') ? '\t' : ',';
    const rows=[];
    let row=[], cell='', quoted=false;
    for(let index=0;index<text.length;index++){
      const character=text[index];
      if(character==='"'){
        if(quoted && text[index+1]==='"'){cell+='"';index++;}
        else if(quoted || !cell) quoted=!quoted;
        else cell+=character;
      }else if(!quoted && character===delimiter){row.push(cell);cell='';}
      else if(!quoted && /[\r\n]/.test(character)){
        if(character==='\r' && text[index+1]==='\n') index++;
        row.push(cell);rows.push(row);row=[];cell='';
      }else cell+=character;
    }
    if(quoted) throw new Error('CSV 的双引号未闭合，请检查文件');
    if(cell || row.length){row.push(cell);rows.push(row);}
    return rows.filter(columns=>columns.some(column=>textValue(column)));
  }
  function fromRows(rows){
    if(!rows.length) return [];
    const head=rows[0].map(value=>textValue(value).replace(/^\uFEFF/,''));
    const stemIndex=head.findIndex(value=>/^(?:题干|题目|问题|question|stem)$/i.test(value));
    const hasHeader=stemIndex>=0;
    const fieldIndex=pattern=>head.findIndex(value=>pattern.test(value));
    return (hasHeader ? rows.slice(1) : rows).map(columns=>{
      const get=index=>index>=0 ? columns[index] ?? '' : '';
      const options=hasHeader ? Array.from({length:8},(_,index)=>get(fieldIndex(new RegExp('^(?:选项\\s*|option\\s*)?'+String.fromCharCode(65+index)+'$','i')))) : columns.slice(2,-2);
      while(options.length && !textValue(options[options.length-1])) options.pop();
      return normalize({
        type:get(hasHeader ? fieldIndex(/^(?:题型|类型|type)$/i) : 0),
        question:get(hasHeader ? stemIndex : 1), options,
        answer:get(hasHeader ? fieldIndex(/^(?:正确答案|参考答案|答案|answer)$/i) : columns.length-2),
        analysis:get(hasHeader ? fieldIndex(/^(?:答案解析|解析|分析|analysis|explanation)$/i) : columns.length-1)
      });
    }).filter(Boolean);
  }
  function parseJSON(input){
    let data=typeof input==='string' ? JSON.parse(input) : input;
    if(data?.format==='brush-backup' || Array.isArray(data?.libs)) throw new Error('这是完整备份，请在主页使用「恢复备份」');
    if(data && !Array.isArray(data) && Array.isArray(data.questions)) data=data.questions;
    if(!Array.isArray(data)) data=[data];
    return data.map(normalize).filter(Boolean);
  }
  function parse(input,filename=''){
    const text=textValue(input);
    if(!text) return [];
    if(/\.(csv|tsv)$/i.test(filename)) return fromRows(csvRows(text));
    if(/\.json$/i.test(filename) || /^\s*(?:\{\s*"|\[\s*\{)/.test(text)) return parseJSON(text);
    if(/^(?:[^\n]*\t){2}/.test(text)) return fromRows(csvRows(text));
    return parseText(text);
  }
  function fingerprint(question){
    const clean=value=>textValue(value).replace(/\s+/g,'').normalize('NFC');
    return JSON.stringify([question.type,clean(question.question),question.options.map(clean),Array.isArray(question.answer) ? question.answer.map(clean) : clean(question.answer)]);
  }
  const api={parse,parseText,parseJSON,csvRows,fromRows,normalize,hasAnswer,issues,fingerprint,typeOf,judgeOf};
  root.QuizParser=api;
  if(typeof module!=='undefined' && module.exports) module.exports=api;
})(typeof globalThis!=='undefined' ? globalThis : window);
