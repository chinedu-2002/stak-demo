async (page) => {
  const cdp = await page.context().newCDPSession(page);
  const scripts = [];
  cdp.on('Debugger.scriptParsed', info => scripts.push(info));
  await cdp.send('Debugger.enable');
  await cdp.send('Debugger.pause');
  const seen = new Set();
  const targets = scripts.filter(s => s.url.includes('/src/') && !seen.has(s.scriptId) && seen.add(s.scriptId));
  const recovered = [];
  for (const script of targets) {
    try {
      const result = await cdp.send('Debugger.getScriptSource', {scriptId: script.scriptId});
      recovered.push({url:script.url,scriptId:script.scriptId,hash:script.hash,sourceMapURL:script.sourceMapURL,source:result.scriptSource});
    } catch (error) { recovered.push({url:script.url,error:String(error)}); }
  }
  await cdp.send('Debugger.resume');
  await cdp.detach();
  return {captured:recovered.length,recovered};
}
