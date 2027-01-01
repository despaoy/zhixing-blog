const fs=require('fs'),path=require('path');
const source=fs.readFileSync(process.argv[2],'utf8');const target=process.argv[3];const a="return { context, page };";if(source.split(a).length!==2)throw Error('helper shape changed');fs.writeFileSync(target,source.replace(a,"await require(process.env.REVIEW_HELPER)(page, origin);\n  "+a));
