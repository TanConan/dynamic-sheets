export function stronglyConnectedComponents<Node>(nodes: Iterable<Node>, neighborsOf: (node: Node) => Iterable<Node>): Node[][] {
  const indices = new Map<Node, number>();
  const lowLinks = new Map<Node, number>();
  const stack: Node[] = [];
  const onStack = new Set<Node>();
  const components: Node[][] = [];

  const visit = (node: Node) => {
    const index = indices.size;
    indices.set(node, index);
    lowLinks.set(node, index);
    stack.push(node);
    onStack.add(node);

    for (const neighbor of neighborsOf(node)) {
      const neighborIndex = indices.get(neighbor);
      if (neighborIndex === undefined) {
        visit(neighbor);
        lowLinks.set(node, Math.min(lowLinks.get(node) ?? index, lowLinks.get(neighbor) ?? index));
      } else if (onStack.has(neighbor)) {
        lowLinks.set(node, Math.min(lowLinks.get(node) ?? index, neighborIndex));
      }
    }

    if (lowLinks.get(node) === index) {
      const component: Node[] = [];
      let member: Node | undefined;
      do {
        member = stack.pop();
        if (member !== undefined) {
          onStack.delete(member);
          component.push(member);
        }
      } while (member !== undefined && member !== node);
      components.push(component);
    }
  };

  for (const node of nodes) {
    if (!indices.has(node)) {
      visit(node);
    }
  }

  return components;
}
