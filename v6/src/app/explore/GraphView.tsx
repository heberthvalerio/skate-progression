import { useMemo, useState, type CSSProperties } from 'react';
import { ReactFlow, Handle, Position, MarkerType, Background, ReactFlowProvider, useReactFlow, type Node, type Edge, type NodeProps, type NodeTypes } from '@xyflow/react';
import { Graph, layout } from '@dagrejs/dagre';
import '@xyflow/react/dist/style.css';
import { ancestry, familyColors, graphStatus, displayStatus, type SkillGraph } from '../../domain/skillGraph';
import { families } from '../../data/catalog';
import type { Progress, Skill } from '../../domain/models';

type NodeData={skill:Skill;status:ReturnType<typeof graphStatus>;label:string;context:boolean;focus:boolean;target:boolean;goal:boolean;related:boolean};
type TrickNode=Node<NodeData,'trick'>;
const WIDTH=176,HEIGHT=76;
const statusSymbol={mastered:'✓',ready:'→',learning:'●',pending:'○',skipped:'–'} as const;
function TrickCard({data}:NodeProps<TrickNode>){
  return <div className={'trick-node node-'+data.status+(data.focus?' node-focus':'')+(data.target?' node-target':'')+(data.context?' node-context':'')+(!data.related?' node-unrelated':'')} style={{'--family-color':familyColors[data.skill.family]} as CSSProperties}>
    <Handle type="target" position={Position.Top} isConnectable={false}/>
    <div className="node-meta"><span>{families[data.skill.family]}</span>{data.goal&&<strong title="Objetivo actual">◎</strong>}</div>
    <strong className="node-name">{data.skill.name}</strong>
    <div className="node-status"><span aria-hidden="true">{statusSymbol[data.status]}</span>{data.label}</div>
    <Handle type="source" position={Position.Bottom} isConnectable={false}/>
  </div>;
}
const nodeTypes:NodeTypes={trick:TrickCard};
function layoutGraph(graph:SkillGraph){
  const g=new Graph().setGraph({rankdir:'TB',nodesep:26,ranksep:52,marginx:18,marginy:18,ranker:'network-simplex'}).setDefaultEdgeLabel(()=>({}));
  graph.skills.forEach(s=>g.setNode(s.id,{width:WIDTH,height:HEIGHT}));
  graph.edges.forEach(e=>g.setEdge(e.source,e.target));
  layout(g);
  return new Map(graph.skills.map(s=>{
    const n=g.node(s.id);
    return [s.id,{x:n.x-WIDTH/2,y:n.y-HEIGHT/2}];
  }));
}
export function GraphView({p,graph,selected,target,onSelect,route}:{p:Progress;graph:SkillGraph;selected:string;target:string;onSelect:(id:string)=>void;route:boolean}){
  if(!graph.skills.length)return <div className="panel"><p>No hay trucos visibles. Cambia el filtro.</p></div>;
  const key=graph.skills.map(s=>s.id).join('|')+(route?'|route':'');
  return <ReactFlowProvider key={key}><Canvas p={p} graph={graph} selected={selected} target={target} onSelect={onSelect} route={route}/></ReactFlowProvider>;
}
function Canvas({p,graph,selected,target,onSelect,route}:{p:Progress;graph:SkillGraph;selected:string;target:string;onSelect:(id:string)=>void;route:boolean}){
  const flow=useReactFlow<TrickNode,Edge>();
  const [expanded,setExpanded]=useState(false);
  const positions=useMemo(()=>layoutGraph(graph),[graph]);
  const highlighted=useMemo(()=>new Set(ancestry([selected]).map(s=>s.id)),[selected]);
  const nodes:TrickNode[]=useMemo(()=>graph.skills.map(s=>({
    id:s.id,type:'trick',position:positions.get(s.id)!,width:WIDTH,height:HEIGHT,
    data:{skill:s,status:graphStatus(s,p),label:displayStatus(s,p),context:!graph.primaryIds.has(s.id)&&!route,focus:s.id===selected,target:route&&s.id===target,goal:s.id===p.goal,related:route||highlighted.has(s.id)||s.dependencies.includes(selected)},
    draggable:false,connectable:false,selectable:true,ariaLabel:s.name+' · '+displayStatus(s,p),
    selected:s.id===selected,zIndex:s.id===selected?5:0,
  })),[graph,positions,p,selected,target,route,highlighted]);
  const edges:Edge[]=useMemo(()=>graph.edges.map(e=>{
    const active=route||highlighted.has(e.source)&&highlighted.has(e.target)||e.source===selected;
    const color=active?'#526b52':'#c2c6ba';
    return {id:e.source+'>'+e.target,source:e.source,target:e.target,type:'smoothstep',style:{stroke:color,strokeWidth:active?2:1.25,opacity:active?1:.58},markerEnd:{type:MarkerType.ArrowClosed,color,width:15,height:15},focusable:false,selectable:false,zIndex:active?2:0};
  }),[graph,selected,route,highlighted]);
  function center(){
    const pos=positions.get(selected);
    if(pos)void flow.setCenter(pos.x+WIDTH/2,pos.y+HEIGHT/2,{zoom:1,duration:250});
  }
  return <div className={'graph-card '+(expanded?'graph-expanded':'')}>
    <div className="graph-toolbar"><span>{graph.skills.length} trucos · {graph.edges.length} conexiones</span><div className="graph-tools">
      <button aria-label="Alejar mapa" onClick={()=>void flow.zoomOut({duration:160})}>−</button>
      <button aria-label="Acercar mapa" onClick={()=>void flow.zoomIn({duration:160})}>+</button>
      <button onClick={()=>void flow.fitView({padding:.13,duration:250,maxZoom:1.1})}>Ver todo</button>
      <button aria-label="Centrar truco seleccionado" onClick={center}>◎</button>
      <button aria-expanded={expanded} onClick={()=>{setExpanded(!expanded);}}> {expanded?'Reducir':'Ampliar'}</button>
    </div></div>
    <div className="graph-canvas" role="region" aria-label={route?'Árbol de la ruta seleccionada':'Mapa interactivo de trucos'}>
      <ReactFlow<TrickNode,Edge>
        nodes={nodes} edges={edges} nodeTypes={nodeTypes}
        onNodeClick={(_,n)=>onSelect(n.id)} onNodeDoubleClick={(_,n)=>{onSelect(n.id);const pos=n.position;void flow.setCenter(pos.x+WIDTH/2,pos.y+HEIGHT/2,{zoom:1,duration:250});}}
        nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} elementsSelectable
        nodesFocusable zoomOnScroll={false} zoomOnDoubleClick={false} zoomOnPinch
        panOnDrag panOnScroll={false} preventScrolling={false} selectionOnDrag={false}
        minZoom={.08} maxZoom={1.7} fitView fitViewOptions={{padding:.13,maxZoom:1.1}}
        deleteKeyCode={null} proOptions={{hideAttribution:true}}
      ><Background gap={18} size={1} color="#dbded4"/></ReactFlow>
    </div>
    <div className="graph-footer"><span>Las flechas van de la base al siguiente truco.</span><span>Arrastra · pellizca para acercar</span><button onClick={()=>document.getElementById('selected-trick')?.scrollIntoView({behavior:'smooth',block:'start'})}>Ver {nodes.find(n=>n.id===selected)?.data.skill.name??'truco seleccionado'} ↓</button></div>
  </div>;
}
