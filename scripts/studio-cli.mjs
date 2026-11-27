import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const STUDIO_ROOT=process.env.PRODUCT_STUDIO_ROOT||'H:\\电商产品图片生成工作流-Antigravity';
const DESKTOP_DIR=path.join(STUDIO_ROOT,'desktop');
const LOCAL_DIR=path.join(STUDIO_ROOT,'.local');
const PRODUCTS_DIR=path.join(STUDIO_ROOT,'products','原图导入');
const OUTPUT_DIR=path.join(STUDIO_ROOT,'output');
const EXPORT_DIR=path.join(process.env.USERPROFILE||'C:\\Users\\Administrator','Downloads','商品工坊上架包');

const loadMod=name=>import(pathToFileURL(path.join(DESKTOP_DIR,name)).href);
const out=obj=>console.log(JSON.stringify(obj,null,2));

async function main(){
 const [cmd,...args]=process.argv.slice(2);
 if(!cmd||cmd==='help'||cmd==='--help'){
  console.log(`Usage: node studio-cli.mjs <command> [args]
Commands:
  import <rawDir> [platform=taobao]
  status <productDir>
  save-specs <productDir> <jsonString>
  save-analysis <productDir> <analysisJsonPath>
  plan <productDir> [provider=gemini-web]
  prepare-job <productDir> <provider> [mode=generate]
  collect <productDir> <jobDir>
  video <bundleDir> [mode=local|gemini]
  export <productDir> [bundleDir]`);
  return;
 }

 const {loadProduct,writeJSON}=await loadMod('product.mjs');

 if(cmd==='import'){
  const [rawDir,platform='taobao']=args;
  if(!rawDir)throw Error('请提供原图目录路径');
  const {importRawPhotos}=await loadMod('creative.mjs');
  const bundle=await importRawPhotos(rawDir,PRODUCTS_DIR,platform);
  out({ok:true,folder:bundle.folder,merchant_code:bundle.product.merchant_code,platform:bundle.product.platform,reference_count:bundle.reference_images.length,references:bundle.reference_images});
  return;
 }

 if(cmd==='status'){
  const [productDir]=args;
  if(!productDir)throw Error('请提供商品目录路径');
  const bundle=await loadProduct(productDir);
  const {missingSkuSpecs}=await loadMod('product-specs.mjs');
  const missing=missingSkuSpecs(bundle.product);
  const a=bundle.product.visual_analysis||{};
  out({
   folder:bundle.folder,
   merchant_code:bundle.product.merchant_code,
   title:bundle.product.title,
   platform:bundle.product.platform,
   visual_style:bundle.product.visual_style||null,
   reference_count:bundle.reference_images.length,
   sku_count:(bundle.product.skus||[]).length,
   missing_specs:missing,
   use_reverse_prompt:bundle.product.use_reverse_prompt!==false,
   has_visual_prompt_dna:!!(typeof a.visual_prompt_dna==='string'&&a.visual_prompt_dna.trim()),
   visual_prompt_dna:a.visual_prompt_dna||'',
   shot_prompt_keys:a.shot_prompts?Object.keys(a.shot_prompts):[],
   check:bundle.check
  });
  return;
 }

 if(cmd==='save-specs'){
  const [productDir,jsonStr]=args;
  if(!productDir||!jsonStr)throw Error('用法: save-specs <productDir> <jsonString>');
  const patch=JSON.parse(jsonStr);
  const bundle=await loadProduct(productDir);
  const next=structuredClone(bundle.product);
  if(patch.title!==undefined){next.title=String(patch.title);next.field_sources={...next.field_sources,title:'用户填写'};}
  if(patch.merchant_code!==undefined)next.merchant_code=String(patch.merchant_code);
  if(patch.platform!==undefined)next.platform=String(patch.platform);
  if(patch.visual_style!==undefined)next.visual_style=String(patch.visual_style);
  if(typeof patch.use_reverse_prompt==='boolean')next.use_reverse_prompt=patch.use_reverse_prompt;
  if(Array.isArray(patch.selling_points)){next.selling_points=patch.selling_points;next.field_sources={...next.field_sources,selling_points:'用户填写'};}
  if(patch.properties&&typeof patch.properties==='object')next.properties={...(next.properties||{}),...patch.properties};
  if(typeof patch.visual_prompt_dna==='string'){
   next.visual_analysis={...(next.visual_analysis||{}),visual_prompt_dna:patch.visual_prompt_dna.trim().slice(0,600)};
   await writeJSON(path.join(bundle.folder,'visual-analysis.json'),next.visual_analysis);
  }
  await writeJSON(path.join(bundle.folder,'product.json'),next);
  const reloaded=await loadProduct(bundle.folder);
  out({ok:true,folder:reloaded.folder,title:reloaded.product.title,platform:reloaded.product.platform,visual_style:reloaded.product.visual_style,properties:reloaded.product.properties});
  return;
 }

 if(cmd==='save-analysis'){
  const [productDir,analysisFile]=args;
  if(!productDir||!analysisFile)throw Error('用法: save-analysis <productDir> <analysisJsonPath>');
  const bundle=await loadProduct(productDir);
  const raw=JSON.parse(await fs.readFile(analysisFile,'utf8'));
  const {normalizeAnalysis}=await loadMod('creative.mjs');
  const {applyListingAnalysis}=await loadMod('listing-analysis.mjs');
  const normalized=normalizeAnalysis(raw,bundle.reference_images.length,{product:bundle.product});
  normalized.reference_files=bundle.reference_images;
  normalized.at=new Date().toISOString();
  const updated=await applyListingAnalysis(bundle,normalized);
  out({ok:true,folder:updated.folder,title:updated.product.title,sku_count:(updated.product.skus||[]).length,visual_prompt_dna:updated.product.visual_analysis?.visual_prompt_dna||'',shot_prompt_keys:Object.keys(updated.product.visual_analysis?.shot_prompts||{})});
  return;
 }

 if(cmd==='plan'){
  const [productDir,provider='gemini-web']=args;
  if(!productDir)throw Error('请提供商品目录路径');
  const bundle=await loadProduct(productDir);
  const {planImages}=await loadMod('creative.mjs');
  const plan=planImages(bundle,{provider});
  out({
   provider,
   reference_errors:plan.reference_errors,
   reverse_prompt:plan.reverse_prompt,
   counts:plan.counts,
   sku_count:plan.sku_plan.tasks.length,
   sample_main_1_refs:plan.tasks[0]?.reference_images,
   sample_main_1_prompt:plan.tasks[0]?.prompt?.slice(0,320)
  });
  return;
 }

 if(cmd==='prepare-job'){
  const [productDir,provider,mode='generate']=args;
  if(!productDir||!provider)throw Error('用法: prepare-job <productDir> <gemini-web|antigravity|antigravity-desktop> [generate|analyze]');
  const bundle=await loadProduct(productDir);
  if(provider==='gemini-web'){
   const {prepareGeminiJob}=await loadMod('generation-provider.mjs');
   const job=await prepareGeminiJob(bundle,STUDIO_ROOT,mode);
   out({ok:true,job});
  }else{
   const {enqueueCodex}=await loadMod('codex-bridge.mjs');
   const job=await enqueueCodex(bundle,{provider,prepareOnly:true,enableSlotQA:true},mode);
   out({ok:true,job});
  }
  return;
 }

 if(cmd==='collect'){
  const [productDir,jobDir]=args;
  if(!productDir||!jobDir)throw Error('用法: collect <productDir> <jobDir>');
  const bundle=await loadProduct(productDir);
  const req=JSON.parse(await fs.readFile(path.join(jobDir,'request.json'),'utf8'));
  const {collectJob}=await loadMod('codex-bridge.mjs');
  const job={id:req.id,dir:jobDir,folder:bundle.folder,provider:req.provider||'antigravity',mode:req.mode||'generate'};
  const collected=await collectJob(job,bundle,OUTPUT_DIR);
  out({ok:true,dir:collected.dir,main:collected.bundle.main_images.length,portrait:(collected.bundle.portrait_images||[]).length,detail:collected.bundle.detail_images.length,sku:(collected.bundle.sku_images||[]).length});
  return;
 }

 if(cmd==='video'){
  const [bundleDir,mode='local']=args;
  if(!bundleDir)throw Error('用法: video <bundleDir> [local|gemini]');
  const bundle=JSON.parse(await fs.readFile(path.join(bundleDir,'bundle.json'),'utf8'));
  const result={dir:bundleDir,bundle};
  if(mode==='gemini'){
   const {attachGeminiProductVideo}=await loadMod('gemini-video.mjs');
   const updated=await attachGeminiProductVideo(result,{local:LOCAL_DIR,log:m=>console.error(m)});
   out({ok:true,video:updated.bundle.video});
  }else{
   const {attachProductVideo}=await loadMod('product-video.mjs');
   const updated=await attachProductVideo(result,{log:m=>console.error(m)});
   out({ok:true,video:updated.bundle.video});
  }
  return;
 }

 if(cmd==='export'){
  const [productDir,bundleDir]=args;
  if(!productDir)throw Error('用法: export <productDir> [bundleDir]');
  const current=await loadProduct(productDir);
  const result=bundleDir?{dir:bundleDir,bundle:JSON.parse(await fs.readFile(path.join(bundleDir,'bundle.json'),'utf8'))}:null;
  const {exportListingPackage}=await loadMod('listing-export.mjs');
  const exported=await exportListingPackage({current,result,outputRoot:OUTPUT_DIR,exportRoot:EXPORT_DIR,log:m=>console.error(m)});
  out({ok:true,exported});
  return;
 }

 throw Error('未知命令：'+cmd);
}

main().catch(err=>{console.error(err.message);process.exit(1);});
