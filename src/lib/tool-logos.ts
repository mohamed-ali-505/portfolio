// Logos for the tools in site.yaml. A tool that is not here shows as text only.
import * as i from 'simple-icons';

export const toolLogos: Record<string, string> = {
  Python: i.siPython.path, 'scikit-learn': i.siScikitlearn.path, Pandas: i.siPandas.path, NumPy: i.siNumpy.path,
  PostgreSQL: i.siPostgresql.path, MySQL: i.siMysql.path, SQLite: i.siSqlite.path, FastAPI: i.siFastapi.path,
  Streamlit: i.siStreamlit.path, LangGraph: i.siLanggraph.path, n8n: i.siN8n.path, MCP: i.siModelcontextprotocol.path,
  'Claude Code': i.siClaudecode.path, Docker: i.siDocker.path, Git: i.siGit.path, JavaScript: i.siJavascript.path,
  TypeScript: i.siTypescript.path, 'Node.js': i.siNodedotjs.path, React: i.siReact.path,
};
