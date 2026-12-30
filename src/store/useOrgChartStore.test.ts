import { beforeEach, describe, expect, it } from "vitest";
import { useOrgChartStore } from "./useOrgChartStore";
import { createBlankChart, createEmptyChart } from "../templates/blank";
import { computeFrameMembership, frameRectPx } from "../lib/frames";
import { CARD_HEIGHT, CARD_WIDTH } from "../lib/compactLayout";
import { computeNodeHeight } from "../lib/nodeStyle";
import { resolveDisplay } from "../types/orgchart";

describe("useOrgChartStore", () => {
  beforeEach(() => {
    useOrgChartStore.getState().loadFile(createBlankChart("blank"));
  });

  it("sélectionne la branche repliée sans ajouter les liens fonctionnels ni modifier le fichier", () => {
    const store = useOrgChartStore.getState();
    const root = store.nodes[0].id;
    store.addNode(root);
    const child = useOrgChartStore.getState().nodes[1].id;
    store.addNode(child);
    store.addNode();
    const { nodes, edges } = useOrgChartStore.getState();
    useOrgChartStore.setState({ collapsedNodeIds: [root, child], edges: [...edges,
      { id: "aux", source: root, target: nodes[3].id, kind: "dotted" }] });
    const before = useOrgChartStore.getState();
    store.selectBranch(root);
    const after = useOrgChartStore.getState();
    expect(after.selectedNodeIds).toEqual(nodes.slice(0, 3).map(n => n.id));
    expect(after.collapsedNodeIds).toEqual([]);
    expect(after.past).toBe(before.past);
    expect(after.nodes).toBe(before.nodes);
  });

  it("ne valide que la version réellement enregistrée et conserve les nouvelles modifications", () => {
    const store = useOrgChartStore.getState();
    store.setTitle("Version enregistrée");
    const snapshot = store.captureSaveSnapshot();
    store.setTitle("Modification pendant l’écriture");
    const handle = { name: "document.orgchart.json" } as FileSystemFileHandle;

    expect(store.markSaved(handle, snapshot)).toBe(false);
    expect(useOrgChartStore.getState().isDirty).toBe(true);
    expect(useOrgChartStore.getState().meta.title).toBe("Modification pendant l’écriture");
    expect(useOrgChartStore.getState().fileHandle).toBe(handle);
  });

  it("ignore la fin d’un enregistrement après ouverture d’un autre document même identique", () => {
    const store = useOrgChartStore.getState();
    const snapshot = store.captureSaveSnapshot();
    const currentHandle = { name: "nouveau.orgchart.json" } as FileSystemFileHandle;
    store.loadFile(snapshot.file, currentHandle);
    store.setTitle("Autre document modifié");

    expect(store.markSaved({ name: "ancien.orgchart.json" } as FileSystemFileHandle, snapshot)).toBe(false);
    expect(useOrgChartStore.getState().fileHandle).toBe(currentHandle);
    expect(useOrgChartStore.getState().isDirty).toBe(true);
  });

  it("ignore la fin d’un enregistrement après un import annulable", () => {
    const store = useOrgChartStore.getState();
    const snapshot = store.captureSaveSnapshot();
    store.loadImportedFile(createBlankChart("blank"));
    expect(store.markSaved({} as FileSystemFileHandle, snapshot)).toBe(false);
    expect(useOrgChartStore.getState().fileHandle).toBeUndefined();
    expect(useOrgChartStore.getState().isDirty).toBe(true);
  });

  it("accepte une écriture inchangée malgré les changements de sélection et de vue", () => {
    const store = useOrgChartStore.getState();
    store.setTitle("Version complète");
    const snapshot = store.captureSaveSnapshot();
    store.selectNode(store.nodes[0].id);
    store.togglePageGuide();
    const handle = {} as FileSystemFileHandle;
    expect(store.markSaved(handle, snapshot)).toBe(true);
    expect(useOrgChartStore.getState().isDirty).toBe(false);
    expect(useOrgChartStore.getState().fileHandle).toBe(handle);
  });

  it("conserve comme non enregistrée une mise à jour collaborative reçue pendant l’écriture", () => {
    const store = useOrgChartStore.getState();
    const snapshot = store.captureSaveSnapshot();
    store.applyCollaborativeFile({ ...snapshot.file, meta: { ...snapshot.file.meta, title: "Mise à jour distante" } });
    expect(store.markSaved(undefined, snapshot)).toBe(false);
    expect(useOrgChartStore.getState().isDirty).toBe(true);
  });

  it("applique un lot de fiches en une fois et refuse un aperçu périmé", () => {
    const snapshot = useOrgChartStore.getState();
    const nodes = snapshot.nodes.map((node) => ({ ...node, data: { ...node.data, name: "Camille" } }));
    expect(snapshot.applyPeopleChanges(snapshot, { nodes, edges: snapshot.edges })).toBe(true);
    expect(useOrgChartStore.getState().nodes[0].data.name).toBe("Camille");
    expect(snapshot.applyPeopleChanges(snapshot, { nodes: snapshot.nodes, edges: snapshot.edges })).toBe(false);
    snapshot.undo();
    expect(useOrgChartStore.getState().nodes).toBe(snapshot.nodes);
  });

  it("préserve les modifications réalisées pendant un enregistrement", () => {
    const snapshot = useOrgChartStore.getState();
    const saved = snapshot.captureSaveSnapshot();
    snapshot.setTitle("Titre modifié pendant l’enregistrement");
    snapshot.markSaved(undefined, saved);
    expect(useOrgChartStore.getState().isDirty).toBe(true);

    const current = useOrgChartStore.getState();
    current.markSaved(undefined, current.captureSaveSnapshot());
    expect(useOrgChartStore.getState().isDirty).toBe(false);
  });

  it("ignore un placement ELK commencé avant l’ouverture d’un autre document", async () => {
    const store = useOrgChartStore.getState();
    const layout = store.applyAutoLayout();
    store.loadFile(createEmptyChart("blank"));

    await layout;
    expect(useOrgChartStore.getState().nodes).toEqual([]);
    expect(useOrgChartStore.getState().isDirty).toBe(false);
    expect(useOrgChartStore.getState().past).toEqual([]);
  });

  it("ne recrée pas une branche dans le document ouvert pendant le calcul", async () => {
    const store = useOrgChartStore.getState();
    const layout = store.addFrameForBranch(store.nodes[0].id);
    store.loadFile(createEmptyChart("blank"));

    expect(await layout).toBeUndefined();
    expect(useOrgChartStore.getState().nodes).toEqual([]);
    expect(useOrgChartStore.getState().frames).toHaveLength(1);
  });

  it("addNode attaches a child to its parent and selects it", () => {
    const { addNode } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId);

    const state = useOrgChartStore.getState();
    expect(state.nodes).toHaveLength(2);
    expect(state.selectedNodeIds).toEqual([state.nodes[1].id]);
    expect(state.edges).toContainEqual(
      expect.objectContaining({ source: rootId, target: state.nodes[1].id })
    );
  });

  it("addNode place chaque nouveau subordonné à droite de la fratrie, sans chevauchement", () => {
    const { addNode } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId);
    addNode(rootId);
    addNode(rootId);

    const state = useOrgChartStore.getState();
    const root = state.nodes.find((n) => n.id === rootId)!;
    const children = state.nodes.filter((n) => n.id !== rootId);
    expect(children).toHaveLength(3);
    // Premier enfant : sous le parent
    expect(children[0].position.x).toBe(root.position.x);
    expect(children[0].position.y).toBeGreaterThan(root.position.y);
    // Les suivants : alignés sur la rangée, chacun à droite du précédent
    for (let i = 1; i < children.length; i++) {
      expect(children[i].position.y).toBe(children[0].position.y);
      expect(children[i].position.x).toBeGreaterThanOrEqual(children[i - 1].position.x + 240);
    }
  });

  it("addNode espace le premier subordonné selon la hauteur réelle du responsable", () => {
    const rootId = useOrgChartStore.getState().nodes[0].id;
    useOrgChartStore.getState().updateNodeData(rootId, {
      department: "Direction",
      email: "direction@example.test",
      phone: "01 02 03 04 05",
    });

    useOrgChartStore.getState().addNode(rootId);

    const state = useOrgChartStore.getState();
    const [root, child] = state.nodes;
    const rootHeight = computeNodeHeight(root, resolveDisplay(state.theme));
    expect(child.position.y).toBe(root.position.y + rootHeight + 76);
  });

  it("place la première personne au centre de la page active", () => {
    useOrgChartStore.getState().loadFile(createEmptyChart());

    useOrgChartStore.getState().addNode();

    const state = useOrgChartStore.getState();
    const frame = state.frames[0];
    const node = state.nodes[0];
    const rect = frameRectPx(frame);
    expect(node.position.x + CARD_WIDTH / 2).toBeCloseTo(rect.x + rect.width / 2);
    expect(node.position.y + CARD_HEIGHT / 2).toBeCloseTo(rect.y + rect.height / 2);
  });

  it("addEdge refuses to create a cycle", () => {
    const { addNode, addEdge } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId); // root -> A
    const aId = useOrgChartStore.getState().nodes[1].id;
    addNode(aId); // A -> B
    const bId = useOrgChartStore.getState().nodes[2].id;

    const edgesBefore = useOrgChartStore.getState().edges;

    // B -> root fermerait la boucle root -> A -> B -> root
    addEdge(bId, rootId);

    expect(useOrgChartStore.getState().edges).toEqual(edgesBefore);
  });

  it("addEdge enforces a single parent per node", () => {
    const { addNode, addEdge } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId); // root -> A
    const aId = useOrgChartStore.getState().nodes[1].id;
    addNode(); // ajoute un nœud B sans parent
    const bId = useOrgChartStore.getState().nodes[2].id;

    addEdge(bId, aId); // B devient le nouveau responsable de A

    const edgesToA = useOrgChartStore.getState().edges.filter((e) => e.target === aId);
    expect(edgesToA).toHaveLength(1);
    expect(edgesToA[0].source).toBe(bId);
  });

  it("deleteEdge retire immédiatement le bon lien, sans perdre la possibilité d’annuler", () => {
    const { addNode, deleteEdge, undo } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;
    addNode(rootId);
    const edge = useOrgChartStore.getState().edges[0];

    deleteEdge(edge.id);
    expect(useOrgChartStore.getState().edges).toEqual([]);

    undo();
    expect(useOrgChartStore.getState().edges).toContainEqual(edge);
  });

  it("deleteEdge ignore un identifiant absent sans créer d’historique fantôme", () => {
    const before = useOrgChartStore.getState();

    useOrgChartStore.getState().deleteEdge("edge-inconnu");

    const after = useOrgChartStore.getState();
    expect(after.edges).toBe(before.edges);
    expect(after.past).toBe(before.past);
  });

  it("addDottedEdge autorise plusieurs rattachements fonctionnels sans toucher au parent", () => {
    const { addNode, addDottedEdge } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId); // root -> A (hiérarchique)
    const aId = useOrgChartStore.getState().nodes[1].id;
    addNode(); // B sans parent
    const bId = useOrgChartStore.getState().nodes[2].id;
    addNode(); // C sans parent
    const cId = useOrgChartStore.getState().nodes[3].id;

    addDottedEdge(bId, aId);
    addDottedEdge(cId, aId);

    const edges = useOrgChartStore.getState().edges;
    // Le parent hiérarchique est conservé, les deux pointillés coexistent
    expect(edges.filter((e) => e.target === aId && e.kind !== "dotted")).toHaveLength(1);
    expect(edges.filter((e) => e.target === aId && e.kind === "dotted")).toHaveLength(2);

    // Un doublon sur la même paire est refusé
    addDottedEdge(bId, aId);
    expect(useOrgChartStore.getState().edges).toHaveLength(edges.length);
  });

  it("setEdgeKind convertit un pointillé en hiérarchique en remplaçant l'ancien parent", () => {
    const { addNode, addDottedEdge, setEdgeKind } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId); // root -> A
    const aId = useOrgChartStore.getState().nodes[1].id;
    addNode(); // B
    const bId = useOrgChartStore.getState().nodes[2].id;

    addDottedEdge(bId, aId);
    const dotted = useOrgChartStore.getState().edges.find((e) => e.kind === "dotted")!;

    setEdgeKind(dotted.id, "hierarchy");

    const edgesToA = useOrgChartStore.getState().edges.filter((e) => e.target === aId);
    expect(edgesToA).toHaveLength(1);
    expect(edgesToA[0].source).toBe(bId);
    expect(edgesToA[0].kind).toBeUndefined(); // hiérarchique
  });

  it("setEdgeKind refuse une conversion qui créerait un cycle hiérarchique", () => {
    const { addNode, addDottedEdge, setEdgeKind } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId); // root -> A
    const aId = useOrgChartStore.getState().nodes[1].id;

    addDottedEdge(aId, rootId); // A --pointillé--> root (autorisé)
    const dotted = useOrgChartStore.getState().edges.find((e) => e.kind === "dotted")!;
    const before = useOrgChartStore.getState().edges;

    setEdgeKind(dotted.id, "hierarchy"); // root deviendrait subordonné de A : cycle

    expect(useOrgChartStore.getState().edges).toEqual(before);
  });

  it("setEdgeKind convertit un hiérarchique en pointillé (le nœud devient racine)", () => {
    const { addNode, setEdgeKind } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId);
    const edge = useOrgChartStore.getState().edges[0];

    setEdgeKind(edge.id, "dotted");

    const updated = useOrgChartStore.getState().edges.find((e) => e.id === edge.id)!;
    expect(updated.kind).toBe("dotted");
    expect(updated.source).toBe(rootId);
  });

  it("personnalise puis réinitialise le corridor d'un lien avec undo", () => {
    const edgeId = useOrgChartStore.getState().edges[0]?.id;
    if (!edgeId) {
      const rootId = useOrgChartStore.getState().nodes[0].id;
      useOrgChartStore.getState().addNode(rootId);
    }
    const id = useOrgChartStore.getState().edges[0].id;

    useOrgChartStore.getState().setEdgeRouting(id, { axis: "y", value: 180 });
    expect(useOrgChartStore.getState().edges[0].routing).toEqual({ axis: "y", value: 180 });

    useOrgChartStore.getState().setEdgeRouting(id, undefined);
    expect(useOrgChartStore.getState().edges[0].routing).toBeUndefined();
    useOrgChartStore.getState().undo();
    expect(useOrgChartStore.getState().edges[0].routing).toEqual({ axis: "y", value: 180 });
  });

  it("mémorise les accroches manuelles d'un lien avec undo", () => {
    const edgeId = useOrgChartStore.getState().edges[0]?.id;
    if (!edgeId) {
      useOrgChartStore.getState().addNode(useOrgChartStore.getState().nodes[0].id);
    }
    const id = useOrgChartStore.getState().edges[0].id;
    useOrgChartStore.getState().setEdgeAnchors(id, {
      source: { side: "bottom", offset: 0.5 },
      target: { side: "top", offset: 0.2 },
    });
    expect(useOrgChartStore.getState().edges[0].anchors?.source).toEqual({ side: "bottom", offset: 0.5 });
    useOrgChartStore.getState().undo();
    expect(useOrgChartStore.getState().edges[0].anchors).toBeUndefined();
  });

  it("setManager remplace le responsable, le retire, et refuse les cycles", () => {
    const { addNode, setManager } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId); // root -> A
    const aId = useOrgChartStore.getState().nodes[1].id;
    addNode(aId); // A -> B
    const bId = useOrgChartStore.getState().nodes[2].id;
    addNode(); // C sans parent
    const cId = useOrgChartStore.getState().nodes[3].id;

    // Remplacement : C devient le responsable de B (une seule arête vers B)
    setManager(bId, cId);
    let edgesToB = useOrgChartStore.getState().edges.filter((e) => e.target === bId);
    expect(edgesToB).toHaveLength(1);
    expect(edgesToB[0].source).toBe(cId);

    // Cycle refusé : B (désormais sous C) ne peut pas devenir responsable de C
    const before = useOrgChartStore.getState().edges;
    setManager(cId, bId);
    expect(useOrgChartStore.getState().edges).toEqual(before);

    // Retrait : B devient racine
    setManager(bId, undefined);
    edgesToB = useOrgChartStore.getState().edges.filter((e) => e.target === bId);
    expect(edgesToB).toHaveLength(0);
  });

  it("duplicateNode clones the node and reattaches it to the same parent", () => {
    const { addNode, duplicateNode } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId);
    const childId = useOrgChartStore.getState().nodes[1].id;
    useOrgChartStore.getState().updateNodeData(childId, { name: "Alice", role: "RH" });

    duplicateNode(childId);

    const state = useOrgChartStore.getState();
    expect(state.nodes).toHaveLength(3);
    const clone = state.nodes[2];
    expect(clone.id).not.toBe(childId);
    expect(clone.data.name).toBe("Alice");
    expect(clone.position).toEqual({
      x: state.nodes[1].position.x + 40,
      y: state.nodes[1].position.y + 40,
    });
    expect(state.edges).toContainEqual(expect.objectContaining({ source: rootId, target: clone.id }));
  });

  it("duplicateNode ignore un rattachement fonctionnel placé avant le responsable hiérarchique", () => {
    const { addNode, addDottedEdge, duplicateNode } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;
    addNode(rootId);
    const childId = useOrgChartStore.getState().nodes[1].id;
    addNode();
    const functionalManagerId = useOrgChartStore.getState().nodes[2].id;
    addDottedEdge(functionalManagerId, childId);

    const current = useOrgChartStore.getState();
    useOrgChartStore.setState({
      edges: [...current.edges].sort((a, b) => Number(b.kind === "dotted") - Number(a.kind === "dotted")),
    });

    duplicateNode(childId);

    const state = useOrgChartStore.getState();
    const clone = state.nodes.at(-1)!;
    expect(state.edges).toContainEqual(
      expect.objectContaining({ source: rootId, target: clone.id })
    );
    expect(state.edges).not.toContainEqual(
      expect.objectContaining({ source: functionalManagerId, target: clone.id })
    );
  });

  it("undo/redo restore previous and next states", () => {
    const { addNode, undo, redo } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId);
    expect(useOrgChartStore.getState().nodes).toHaveLength(2);

    undo();
    expect(useOrgChartStore.getState().nodes).toHaveLength(1);

    redo();
    expect(useOrgChartStore.getState().nodes).toHaveLength(2);
  });

  it("undo is a no-op when there is no history", () => {
    const before = useOrgChartStore.getState().nodes;
    useOrgChartStore.getState().undo();
    expect(useOrgChartStore.getState().nodes).toBe(before);
  });

  it("un import ouvre un nouveau document annulable et sans réutiliser le fichier courant", () => {
    const original = useOrgChartStore.getState().toFile();
    const handle = {} as FileSystemFileHandle;
    useOrgChartStore.getState().loadFile(original, handle);
    const imported = createEmptyChart();
    imported.meta.title = "Import équipe";

    useOrgChartStore.getState().loadImportedFile(imported);

    let state = useOrgChartStore.getState();
    expect(state.meta.title).toBe("Import équipe");
    expect(state.fileHandle).toBeUndefined();
    expect(state.isDirty).toBe(true);
    expect(state.past).toHaveLength(1);

    state.undo();
    state = useOrgChartStore.getState();
    expect(state.meta.title).toBe(original.meta.title);
    expect(state.nodes).toEqual(original.nodes);
  });

  it("une mise à jour collaborative conserve la sélection valide et isole le fichier de l'invité", () => {
    const original = useOrgChartStore.getState().toFile();
    const handle = {} as FileSystemFileHandle;
    useOrgChartStore.getState().loadFile(original, handle);
    const selectedId = original.nodes[0].id;
    useOrgChartStore.getState().selectNode(selectedId);
    useOrgChartStore.getState().setTitle("Modification locale");

    const remote = {
      ...original,
      meta: { ...original.meta, title: "Document partagé" },
    };
    useOrgChartStore.getState().applyCollaborativeFile(remote, true);

    const state = useOrgChartStore.getState();
    expect(state.meta.title).toBe("Document partagé");
    expect(state.selectedNodeIds).toEqual([selectedId]);
    expect(state.fileHandle).toBeUndefined();
    expect(state.past).toEqual([]);
    expect(state.future).toEqual([]);
    expect(state.isDirty).toBe(true);
  });

  it("deleteNode also removes its connected edges", () => {
    const { addNode, deleteNode } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;

    addNode(rootId);
    const childId = useOrgChartStore.getState().nodes[1].id;

    deleteNode(rootId);

    const state = useOrgChartStore.getState();
    expect(state.nodes.map((n) => n.id)).toEqual([childId]);
    expect(state.edges).toHaveLength(0);
  });

  it("setNodePosition et deleteNodes ignorent les ids inconnus (éléments d'édition) sans polluer l'historique", () => {
    const before = useOrgChartStore.getState();

    useOrgChartStore.getState().setNodePosition("chrome:title", { x: 10, y: 10 });
    useOrgChartStore.getState().deleteNodes(["chrome:title", "__page-guide__"]);

    const after = useOrgChartStore.getState();
    expect(after.nodes).toBe(before.nodes);
    expect(after.past).toHaveLength(before.past.length);
  });

  it("setNodePositions déplace une sélection dans une seule étape annulable", () => {
    const rootId = useOrgChartStore.getState().nodes[0].id;
    useOrgChartStore.getState().addNode(rootId);
    const before = useOrgChartStore.getState();
    const [root, child] = before.nodes;

    useOrgChartStore.getState().setNodePositions([
      { id: root.id, position: { x: 100, y: 200 } },
      { id: child.id, position: { x: 300, y: 400 } },
      { id: "chrome:title", position: { x: 0, y: 0 } },
    ]);

    const moved = useOrgChartStore.getState();
    expect(moved.nodes.map((node) => node.position)).toEqual([
      { x: 100, y: 200 },
      { x: 300, y: 400 },
    ]);
    expect(moved.past).toHaveLength(before.past.length + 1);

    moved.selectNodes([root.id, child.id]);
    moved.undo();
    const restored = useOrgChartStore.getState();
    expect(restored.nodes).toEqual(before.nodes);
    expect(restored.selectedNodeIds).toEqual([root.id, child.id]);

    restored.redo();
    expect(useOrgChartStore.getState().selectedNodeIds).toEqual([root.id, child.id]);
  });

  it("setNodePositions ignore une mise à jour vide ou inchangée", () => {
    const before = useOrgChartStore.getState();
    const node = before.nodes[0];

    useOrgChartStore.getState().setNodePositions([
      { id: node.id, position: { ...node.position } },
      { id: "frame:unknown", position: { x: 1, y: 2 } },
    ]);

    expect(useOrgChartStore.getState()).toBe(before);
  });

  it("selectNodes est idempotent quand React Flow réémet la même sélection", () => {
    const rootId = useOrgChartStore.getState().nodes[0].id;
    useOrgChartStore.getState().selectNodes([rootId]);
    const selected = useOrgChartStore.getState().selectedNodeIds;

    useOrgChartStore.getState().selectNodes([rootId]);

    expect(useOrgChartStore.getState().selectedNodeIds).toBe(selected);
  });

  it("selectNodes est idempotent même si la sélection est réémise dans un autre ordre", () => {
    // React Flow peut réémettre la même composition dans un ordre différent
    // après une synchronisation d'arêtes : changer d'état à chaque émission
    // entretient une boucle de reconstructions (Maximum update depth).
    useOrgChartStore.getState().addNode(useOrgChartStore.getState().nodes[0].id);
    const [a, b] = useOrgChartStore.getState().nodes.map((n) => n.id);
    useOrgChartStore.getState().selectNodes([a, b]);
    const selected = useOrgChartStore.getState().selectedNodeIds;

    useOrgChartStore.getState().selectNodes([b, a]);

    expect(useOrgChartStore.getState().selectedNodeIds).toBe(selected);
  });

  it("selectNode révèle un membre masqué par une branche repliée", () => {
    const rootId = useOrgChartStore.getState().nodes[0].id;
    useOrgChartStore.getState().addNode(rootId);
    const childId = useOrgChartStore.getState().nodes[1].id;
    useOrgChartStore.getState().addNode(childId);
    const grandchildId = useOrgChartStore.getState().nodes[2].id;

    useOrgChartStore.getState().toggleCollapsed(rootId);
    expect(useOrgChartStore.getState().collapsedNodeIds).toContain(rootId);

    useOrgChartStore.getState().selectNode(grandchildId);

    expect(useOrgChartStore.getState().selectedNodeIds).toEqual([grandchildId]);
    expect(useOrgChartStore.getState().collapsedNodeIds).not.toContain(rootId);
  });

  it("ajouter sous un responsable replié révèle immédiatement la nouvelle carte", () => {
    const rootId = useOrgChartStore.getState().nodes[0].id;
    useOrgChartStore.getState().addNode(rootId);
    useOrgChartStore.getState().toggleCollapsed(rootId);

    useOrgChartStore.getState().addNode(rootId);

    expect(useOrgChartStore.getState().collapsedNodeIds).not.toContain(rootId);
    expect(useOrgChartStore.getState().selectedNodeIds).toEqual([
      useOrgChartStore.getState().nodes.at(-1)!.id,
    ]);
  });
});

describe("useOrgChartStore — frames multi-pages", () => {
  it("normalise aussi les ids dupliqués reçus hors parseur", () => {
    const file = createBlankChart("glass-cap");
    const page = file.frames![0];
    file.frames = [page, { ...page, name: "Page dupliquée" }];

    useOrgChartStore.getState().applyCollaborativeFile(file);

    expect(useOrgChartStore.getState().frames.map((frame) => frame.id)).toEqual([
      "page-1",
      "page-1-2",
    ]);
  });

  beforeEach(() => {
    const legacy = createBlankChart("blank");
    useOrgChartStore.getState().loadFile({ ...legacy, frames: undefined });
  });

  it("addFrame crée une page nommée, undoable, sérialisée dans le fichier", () => {
    const id = useOrgChartStore.getState().addFrame();

    const state = useOrgChartStore.getState();
    expect(state.frames).toHaveLength(1);
    expect(state.frames[0].id).toBe(id);
    expect(state.frames[0].name).toBe("Page 1");
    expect(state.frames[0].page.placement).toBe("exact");
    expect(state.toFile().frames).toHaveLength(1);

    state.undo();
    const afterUndo = useOrgChartStore.getState();
    expect(afterUndo.frames).toHaveLength(0);
    // Champ additif : omis tant qu'aucune page n'existe
    expect(afterUndo.toFile().frames).toBeUndefined();
  });

  it("moveFrameWithContent déplace la feuille et ses cartes du même delta en une entrée d'historique", () => {
    const frameId = useOrgChartStore.getState().addFrame();
    const frame = useOrgChartStore.getState().frames[0];
    const rootId = useOrgChartStore.getState().nodes[0].id;
    // Place la racine dans la feuille
    useOrgChartStore.getState().setNodePosition(rootId, { x: frame.position.x + 100, y: frame.position.y + 100 });
    const pastBefore = useOrgChartStore.getState().past.length;

    useOrgChartStore
      .getState()
      .moveFrameWithContent(frameId, { x: frame.position.x + 500, y: frame.position.y + 40 }, [rootId]);

    const state = useOrgChartStore.getState();
    expect(state.frames[0].position).toEqual({ x: frame.position.x + 500, y: frame.position.y + 40 });
    expect(state.nodes[0].position).toEqual({ x: frame.position.x + 600, y: frame.position.y + 140 });
    expect(state.past).toHaveLength(pastBefore + 1);

    state.undo();
    expect(useOrgChartStore.getState().nodes[0].position).toEqual({
      x: frame.position.x + 100,
      y: frame.position.y + 100,
    });
  });

  it("duplicateFrame clone la page, ses cartes et les liens internes uniquement", () => {
    const { addFrame, addNode } = useOrgChartStore.getState();
    const frameId = addFrame();
    const frame = useOrgChartStore.getState().frames[0];
    const rootId = useOrgChartStore.getState().nodes[0].id;

    // root (hors page) -> A (dans la page) -> B (dans la page)
    addNode(rootId);
    const aId = useOrgChartStore.getState().nodes[1].id;
    addNode(aId);
    const bId = useOrgChartStore.getState().nodes[2].id;
    useOrgChartStore.getState().setNodePosition(rootId, { x: frame.position.x - 2000, y: 0 });
    useOrgChartStore.getState().setNodePosition(aId, { x: frame.position.x + 100, y: frame.position.y + 100 });
    useOrgChartStore.getState().setNodePosition(bId, { x: frame.position.x + 100, y: frame.position.y + 400 });

    const cloneId = useOrgChartStore.getState().duplicateFrame(frameId)!;

    const state = useOrgChartStore.getState();
    expect(state.frames).toHaveLength(2);
    const clone = state.frames.find((f) => f.id === cloneId)!;
    expect(clone.name).toContain("(copie)");
    // 3 originaux + 2 copies (root hors page n'est pas copié)
    expect(state.nodes).toHaveLength(5);
    // Un seul lien interne copié (A -> B) ; le lien root -> A ne l'est pas
    expect(state.edges).toHaveLength(3);
    const copies = state.nodes.slice(3);
    const dx = clone.position.x - frame.position.x;
    expect(copies[0].position.x).toBeCloseTo(frame.position.x + 100 + dx, 6);
  });

  it("reorderFrame échange l'ordre d'export", () => {
    const first = useOrgChartStore.getState().addFrame();
    const second = useOrgChartStore.getState().addFrame();

    useOrgChartStore.getState().reorderFrame(second, -1);
    expect(useOrgChartStore.getState().frames.map((f) => f.id)).toEqual([second, first]);

    // Bornes : pas de déplacement hors du tableau
    useOrgChartStore.getState().reorderFrame(second, -1);
    expect(useOrgChartStore.getState().frames.map((f) => f.id)).toEqual([second, first]);
  });

  it("updateFrame renomme et change le format de page", () => {
    const id = useOrgChartStore.getState().addFrame();

    useOrgChartStore.getState().updateFrame(id, {
      name: "Direction",
      page: { format: "a3", orientation: "portrait", margin: 12 },
    });

    const frame = useOrgChartStore.getState().frames[0];
    expect(frame.name).toBe("Direction");
    expect(frame.page.format).toBe("a3");
  });

  it("setFrameChromeElement stocke une mise en forme propre à la page et l'annule", () => {
    const id = useOrgChartStore.getState().addFrame();

    useOrgChartStore.getState().setFrameChromeElement(id, "title", {
      x: 5,
      y: 5,
      size: 18,
      bold: false,
      italic: true,
      color: "#2457A6",
    });

    expect(useOrgChartStore.getState().frames[0].chromeLayout?.title).toMatchObject({
      bold: false,
      italic: true,
      color: "#2457A6",
    });

    useOrgChartStore.getState().undo();
    expect(useOrgChartStore.getState().frames[0].chromeLayout?.title).toBeUndefined();
  });

  it("conserve le repère couleur facultatif d'une page dans le fichier et sa copie", () => {
    const frameId = useOrgChartStore.getState().addFrame();

    useOrgChartStore.getState().updateFrame(frameId, { color: "#2563EB" });
    expect(useOrgChartStore.getState().toFile().frames?.[0].color).toBe("#2563EB");

    const copyId = useOrgChartStore.getState().duplicateFrame(frameId)!;
    expect(useOrgChartStore.getState().frames.find((frame) => frame.id === copyId)?.color).toBe("#2563EB");
  });

  it("conserve les éléments libres propres à une page, y compris après duplication", () => {
    const frameId = useOrgChartStore.getState().addFrame();
    const elementId = useOrgChartStore.getState().addFrameElement(frameId, {
      type: "text",
      value: "Direction France",
      x: 12,
      y: 20,
      width: 80,
      height: 14,
      fontSize: 12,
    });
    expect(elementId).toBeDefined();
    useOrgChartStore.getState().updateFrameElement(frameId, elementId!, { value: "Direction Europe" });
    expect(useOrgChartStore.getState().toFile().frames?.[0].elements?.[0]).toMatchObject({
      type: "text",
      value: "Direction Europe",
    });

    const copyId = useOrgChartStore.getState().duplicateFrame(frameId)!;
    const copy = useOrgChartStore.getState().frames.find((frame) => frame.id === copyId)!;
    expect(copy.elements?.[0]).toMatchObject({ value: "Direction Europe" });
    expect(copy.elements?.[0].id).not.toBe(elementId);

    useOrgChartStore.getState().deleteFrameElement(frameId, elementId!);
    expect(useOrgChartStore.getState().frames.find((frame) => frame.id === frameId)?.elements).toEqual([]);
  });

  it("déplace et redimensionne un élément libre sans toucher aux cartes de la page", () => {
    const frameId = useOrgChartStore.getState().addFrame();
    const elementId = useOrgChartStore.getState().addFrameElement(frameId, {
      type: "text", value: "Note", x: 8, y: 10, width: 40, height: 12, fontSize: 10,
    })!;
    const beforeNodes = useOrgChartStore.getState().nodes.map((node) => ({ id: node.id, position: node.position }));

    useOrgChartStore.getState().updateFrameElement(frameId, elementId, {
      x: 44, y: 18, width: 72, height: 20, fontSize: 16,
    });

    expect(useOrgChartStore.getState().frames[0].elements?.[0]).toMatchObject({
      x: 44, y: 18, width: 72, height: 20, fontSize: 16,
    });
    expect(useOrgChartStore.getState().nodes.map((node) => ({ id: node.id, position: node.position }))).toEqual(beforeNodes);
  });

  it("génère uniquement les directions choisies et annule la création en une étape", async () => {
    const { addNode, prepareDirectionPages } = useOrgChartStore.getState();
    const root = useOrgChartStore.getState().nodes[0].id;
    const makeTeam = () => {
      addNode(root);
      const lead = useOrgChartStore.getState().selectedNodeIds[0];
      addNode(lead);
      return lead;
    };
    const a = makeTeam();
    const b = makeTeam();
    const before = useOrgChartStore.getState().toFile();
    const preview = await prepareDirectionPages([a, b]);
    expect(preview.teams.map(({ id, count, fits }) => ({ id, count, fits }))).toEqual([
      { id: a, count: 2, fits: true }, { id: b, count: 2, fits: true },
    ]);
    expect(useOrgChartStore.getState().toFile()).toEqual(before);

    const ids = preview.apply([b]);
    expect(ids).toHaveLength(1);
    const after = useOrgChartStore.getState();
    expect(after.nodes.slice(0, before.nodes.length)).toEqual(before.nodes);
    expect(computeFrameMembership(after.frames, after.nodes).byFrame.get(ids![0])).toHaveLength(2);
    after.undo();
    expect(useOrgChartStore.getState().toFile()).toEqual(before);
  });

  it("refuse un aperçu si le document a changé et garde la vue d’équipe hors fichier", async () => {
    const state = useOrgChartStore.getState();
    const root = state.nodes[0].id;
    state.addNode(root);
    const before = state.toFile();
    state.setTeamView(root);
    expect(useOrgChartStore.getState().teamViewRootId).toBe(root);
    expect(state.toFile()).toEqual(before);
    state.setTeamView(null);
    expect(useOrgChartStore.getState().teamViewRootId).toBeNull();

    const preview = await state.prepareDirectionPages([root]);
    state.setTitle("Modifié entre temps");
    expect(preview.apply([root])).toBeNull();
    expect(state.toFile().frames).toEqual(before.frames);
  });

  it("addFrameForBranch copie le sous-arbre dans une nouvelle page rangée", async () => {
    const { addNode } = useOrgChartStore.getState();
    const rootId = useOrgChartStore.getState().nodes[0].id;
    addNode(rootId);
    const aId = useOrgChartStore.getState().nodes[1].id;
    addNode(aId);

    const frameId = await useOrgChartStore.getState().addFrameForBranch(aId);

    const state = useOrgChartStore.getState();
    expect(frameId).toBeDefined();
    const frame = state.frames.find((f) => f.id === frameId)!;
    // A + son subordonné copiés (le root ne fait pas partie de la branche)
    expect(state.nodes).toHaveLength(5);
    expect(state.edges).toHaveLength(3);
    // Les copies sont posées dans la feuille (appartenance géométrique)
    const membership = computeFrameMembership(state.frames, state.nodes);
    expect(membership.byFrame.get(frame.id)).toHaveLength(2);
  });
});
