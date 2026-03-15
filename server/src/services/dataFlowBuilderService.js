import DataInventory from '../models/DataInventory.js';
import DataFlow from '../models/DataFlow.js';

const PREBUILT_NODES = [
  {
    nodeId: 'dept-hr',
    label: 'HR',
    department: 'HR',
    dataHeld: ['name', 'aadhaar']
  },
  {
    nodeId: 'dept-finance',
    label: 'Finance',
    department: 'Finance',
    dataHeld: ['salary', 'bank']
  },
  {
    nodeId: 'sys-payroll',
    label: 'Payroll System',
    department: 'Payroll',
    dataHeld: ['salary']
  },
  {
    nodeId: 'sys-bank-api',
    label: 'Bank API',
    department: 'Bank Integration',
    dataHeld: ['account', 'ifsc']
  },
  {
    nodeId: 'dept-marketing',
    label: 'Marketing',
    department: 'Marketing',
    dataHeld: ['email', 'phone']
  },
  {
    nodeId: 'sys-third-party-ads',
    label: 'Third Party Ads',
    department: 'External Vendor',
    dataHeld: ['email', 'phone']
  }
];

const PREBUILT_EDGES = [
  {
    edgeId: 'edge-hr-finance',
    source: 'dept-hr',
    target: 'dept-finance',
    dataType: 'name,aadhaar,salary'
  },
  {
    edgeId: 'edge-hr-payroll',
    source: 'dept-hr',
    target: 'sys-payroll',
    dataType: 'salary'
  },
  {
    edgeId: 'edge-payroll-bank',
    source: 'sys-payroll',
    target: 'sys-bank-api',
    dataType: 'account,ifsc'
  },
  {
    edgeId: 'edge-marketing-third-party-ads',
    source: 'dept-marketing',
    target: 'sys-third-party-ads',
    dataType: 'email,phone (HIGH_RISK)'
  }
];

const normalizeId = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const topColumns = (inventory) => {
  const names = (inventory.columns || []).map((column) => column?.name).filter(Boolean);
  return [...new Set(names)].slice(0, 5);
};

const buildFlow = (inventories = []) => {
  const nodes = [...PREBUILT_NODES];
  const edges = [...PREBUILT_EDGES];

  const existingDepartments = new Set(PREBUILT_NODES.map((node) => normalizeId(node.department)));

  inventories.forEach((inventory) => {
    const department = inventory.ownerDepartment || 'General';
    const departmentKey = normalizeId(department);
    const dataFields = topColumns(inventory);

    if (!existingDepartments.has(departmentKey)) {
      nodes.push({
        nodeId: `dept-${departmentKey}`,
        label: department,
        department,
        dataHeld: dataFields.length ? dataFields : ['dataset_record']
      });
      existingDepartments.add(departmentKey);
    }

    const datasetNodeId = `dataset-${normalizeId(inventory.datasetName)}-${String(inventory._id).slice(-5)}`;
    nodes.push({
      nodeId: datasetNodeId,
      label: inventory.datasetName,
      department,
      dataHeld: dataFields.length ? dataFields : ['dataset_record']
    });

    edges.push({
      edgeId: `edge-${departmentKey}-${String(inventory._id).slice(-5)}`,
      source: `dept-${departmentKey}`,
      target: datasetNodeId,
      dataType: inventory.overallClassification || 'non_personal'
    });

    if (departmentKey === 'marketing' || inventory.overallClassification === 'pii') {
      edges.push({
        edgeId: `edge-${datasetNodeId}-third-party`,
        source: datasetNodeId,
        target: 'sys-third-party-ads',
        dataType: 'possible_external_sharing'
      });
    }

    if (inventory.overallClassification === 'financial') {
      edges.push({
        edgeId: `edge-${datasetNodeId}-finance`,
        source: datasetNodeId,
        target: 'dept-finance',
        dataType: 'financial_records'
      });
    }
  });

  return {
    name: 'Auto Data Flow Map',
    nodes,
    edges
  };
};

export const syncAutoDataFlow = async () => {
  const inventories = await DataInventory.find().lean();
  const generated = buildFlow(inventories);

  let flow = await DataFlow.findOne();
  if (!flow) {
    flow = await DataFlow.create(generated);
  } else {
    flow.name = generated.name;
    flow.nodes = generated.nodes;
    flow.edges = generated.edges;
    await flow.save();
  }

  return flow;
};
