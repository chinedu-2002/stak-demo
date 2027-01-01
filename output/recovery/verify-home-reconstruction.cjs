const fs = require('node:fs');
const path = require('node:path');
const parser = require('@babel/parser');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '../..');
const oldSource = fs.readFileSync(path.join(root, 'stak-demo-web/frontend/dist/assets/_app.home-CN7wmkjT.js'), 'utf8');
const candidate = fs.readFileSync(path.join(__dirname, 'home-reconstructed.tsx'), 'utf8');
const candidateJS = esbuild.transformSync(candidate, {loader:'tsx', jsx:'automatic', format:'esm', target:'esnext'}).code;
const oldAST = parser.parse(oldSource, {sourceType:'module'});
const newAST = parser.parse(candidateJS, {sourceType:'module'});
const oldFunction = name => oldAST.program.body.find(n=>n.type==='FunctionDeclaration' && n.id.name===name);
const newFunction = name => newAST.program.body.find(n=>n.type==='FunctionDeclaration' && n.id.name===name);
const getReturn = fn => fn.body.body.find(n=>n.type==='ReturnStatement').argument;
const ignore = new Set(['start','end','loc','extra','leadingComments','trailingComments','innerComments','shorthand']);
function normalized(node, aliases) {
	if (Array.isArray(node)) return node.map(n=>normalized(n, aliases));
	if (!node || typeof node!=='object') return node;
	if (node.type==='TemplateElement') return {type:'TemplateElement',tail:node.tail,value:{cooked:node.value.cooked}};
	if (node.type==='UnaryExpression' && node.operator==='!' && node.argument.type==='NumericLiteral') return {type:'BooleanLiteral',value:!node.argument.value};
	if (node.type==='Identifier') return {type:'Identifier',name:aliases[node.name] || node.name};
	if (node.type==='MemberExpression' && node.object.type==='Identifier' && node.object.name==='e' && ['jsx','jsxs'].includes(node.property.name)) return {type:'Identifier',name:node.property.name};
	if (node.type==='ObjectProperty') return {type:'ObjectProperty',computed:node.computed,method:node.method||false,key:node.key.type==='Identifier'?node.key.name:node.key.value,value:normalized(node.value,aliases)};
	return Object.fromEntries(Object.entries(node).filter(([k])=>!ignore.has(k)).map(([k,v])=>[k,normalized(v,aliases)]));
}
const globals = {j:'Link',o:'cn',p:'MOOD',m:'SubpixelRect',z:'StoryCopy',w:'FigmaFile',S:'A',k:'marketMood',g:'homePromos',i:'HOME',A:'DensityImg',R:'PROMO_CARD',u:'WHY',y:'DECK',Y:'DeckIllustration',T:'GlassFile',ae:'PICK_LABEL_TOP'};
const checks = [
	['ee','MarketMoodCard',{t:'left',s:'mid',a:'right'}],
	['z','StoryCopy',{t:'story'}],
	['te','WhyCard',{t:'techShare',s:'body'}],
	['se','DeckPromoCard',{t:'remaining',s:'decided',a:'body'}],
	['ie','SeePicks',{t:'remaining',s:'caption'}],
	['U','HomeLive',{N:'root',B:'PageHeader',_:'useAccountDisplay',r:'onBell',l:'panel',H:'NotificationsPanel',C:'seat',n:'setPanel',$:'col',D:'PROMO_ROW',te:'WhyCard',se:'DeckPromoCard',ie:'SeePicks',ee:'MarketMoodCard',c:'stats',b:'isFirstRun'}]
];
let failed = false;
for (const [oldName, name, locals] of checks) {
	const oldNormalized = normalized(getReturn(oldFunction(oldName)), {...globals,...locals});
	const newNormalized = normalized(getReturn(newFunction(name)), {});
	const before = JSON.stringify(oldNormalized);
	const after = JSON.stringify(newNormalized);
	const equal = before===after;
	console.log(name+': '+(equal?'IDENTICAL RENDER AST':'DIFF'));
	if (name!=='HomeLive') {
		const beforeBody = normalized(oldFunction(oldName).body,{...globals,...locals});
		const afterBody = normalized(newFunction(name).body,{});
		const bodyEqual=JSON.stringify(beforeBody)===JSON.stringify(afterBody);
		console.log(name+': '+(bodyEqual?'IDENTICAL FULL HELPER AST':'HELPER BODY DIFF'));
		if(!bodyEqual) {
			failed=true;
			fs.writeFileSync(path.join(__dirname,name+'-body-before.json'),JSON.stringify(beforeBody,null,2));
			fs.writeFileSync(path.join(__dirname,name+'-body-after.json'),JSON.stringify(afterBody,null,2));
		}
	}
	if(!equal) {
		failed=true;
		fs.writeFileSync(path.join(__dirname,name+'-before.json'),JSON.stringify(oldNormalized,null,2));
		fs.writeFileSync(path.join(__dirname,name+'-after.json'),JSON.stringify(newNormalized,null,2));
	}
}
process.exitCode=failed?1:0;
