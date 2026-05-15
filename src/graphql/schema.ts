import { buildSchema } from 'graphql';

export const schema = buildSchema(`
  type Query {
    dashboard(tenantId: Int!): DashboardData!
    tasks(tenantId: Int!, first: Int, after: String): TaskConnection!
    task(id: Int!): Task
    workflows(tenantId: Int!, first: Int, after: String): WorkflowConnection!
    workflow(id: Int!): Workflow
    workers(tenantId: Int!): [Worker!]!
    deadLetterTasks(tenantId: Int!, first: Int, after: String): DeadLetterTaskConnection!
    alerts(tenantId: Int!, first: Int, after: String): AlertConnection!
    calendarEvents(tenantId: Int!, startDate: String!, endDate: String!): [CalendarEvent!]!
  }

  type Mutation {
    createTask(input: CreateTaskInput!): Task!
    updateTask(id: Int!, input: UpdateTaskInput!): Task!
    deleteTask(id: Int!): Boolean!
    triggerTask(id: Int!): TaskInstance!
    
    createWorkflow(input: CreateWorkflowInput!): Workflow!
    publishWorkflow(id: Int!): Workflow!
    triggerWorkflow(id: Int!, initialContext: JSON): WorkflowInstance!
    addWorkflowNode(workflowId: Int!, input: WorkflowNodeInput!): WorkflowNode!
    addWorkflowEdge(workflowId: Int!, input: WorkflowEdgeInput!): WorkflowEdge!
    
    createTenant(input: CreateTenantInput!): Tenant!
    updateTenantQuota(id: Int!, input: TenantQuotaInput!): TenantQuota!
    
    createAlertRule(input: CreateAlertRuleInput!): AlertRule!
    acknowledgeAlert(id: Int!): AlertHistory!
    
    addBlackoutPeriod(input: BlackoutPeriodInput!): CalendarEvent!
    removeBlackoutPeriod(id: Int!): Boolean!
    
    retryDeadLetterTask(id: Int!): Boolean!
    ignoreDeadLetterTask(id: Int!): Boolean!
    
    registerWorker(input: RegisterWorkerInput!): Worker!
  }

  type DashboardData {
    totalExecutions: Int!
    successfulExecutions: Int!
    failedExecutions: Int!
    successRate: Float!
    avgDurationMs: Float!
    p99DurationMs: Float!
    executionTrend: [TrendDataPoint!]!
    topFailedTasks: [TaskFailureStat!]!
    workerStatus: WorkerStatus!
    recentAlerts: [AlertHistory!]!
    activeWorkflows: Int!
  }

  type TrendDataPoint {
    timestamp: String!
    value: Int!
  }

  type TaskFailureStat {
    taskId: Int!
    taskName: String!
    failureCount: Int!
    lastFailureAt: String!
  }

  type WorkerStatus {
    total: Int!
    online: Int!
    offline: Int!
    runningTasks: Int!
  }

  type TaskConnection {
    edges: [TaskEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  type TaskEdge {
    node: Task!
    cursor: String!
  }

  type Task {
    id: Int!
    tenantId: Int!
    name: String!
    type: String!
    cronExpression: String
    intervalSeconds: Int
    delaySeconds: Int
    handlerKey: String!
    params: JSON
    timeoutSeconds: Int!
    retryCount: Int!
    status: String!
    tags: JSON
    nextRunAt: String
    version: Int!
    missedScheduleStrategy: String!
    createdAt: String!
    updatedAt: String!
    recentInstances: [TaskInstance!]
  }

  type TaskInstance {
    id: Int!
    taskId: Int!
    scheduledAt: String!
    startedAt: String
    completedAt: String
    status: String!
    traceId: String!
    retryCount: Int!
    workerId: Int
    output: JSON
    error: String
    durationMs: Float
  }

  type WorkflowConnection {
    edges: [WorkflowEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  type Workflow {
    id: Int!
    tenantId: Int!
    name: String!
    description: String
    version: Int!
    status: String!
    nodes: [WorkflowNode!]!
    edges: [WorkflowEdge!]!
    recentInstances: [WorkflowInstance!]
    createdAt: String!
    updatedAt: String!
  }

  type WorkflowNode {
    id: Int!
    workflowId: Int!
    name: String!
    taskId: Int
    inDegree: Int!
    conditionExpression: String
    positionX: Int!
    positionY: Int!
  }

  type WorkflowEdge {
    id: Int!
    workflowId: Int!
    sourceNodeId: Int!
    targetNodeId: Int!
    conditionExpression: String
  }

  type WorkflowInstance {
    id: Int!
    workflowId: Int!
    version: Int!
    status: String!
    triggerType: String!
    startedAt: String!
    completedAt: String
    context: JSON
    nodeInstances: [WorkflowNodeInstance!]
  }

  type WorkflowNodeInstance {
    id: Int!
    workflowInstanceId: Int!
    nodeId: Int!
    taskInstanceId: Int
    status: String!
    output: JSON
    error: String
    startedAt: String
    completedAt: String
  }

  type Worker {
    id: Int!
    tenantId: Int!
    name: String!
    hostname: String!
    ipAddress: String!
    port: Int!
    maxParallel: Int!
    currentRunning: Int!
    status: String!
    lastHeartbeat: String!
    registeredAt: String!
  }

  type DeadLetterTaskConnection {
    edges: [DeadLetterTaskEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  type DeadLetterTaskEdge {
    node: DeadLetterTask!
    cursor: String!
  }

  type DeadLetterTask {
    id: Int!
    tenantId: Int!
    taskInstanceId: Int!
    taskName: String!
    params: JSON
    failureReason: String
    failedAt: String!
    retryCount: Int!
    processed: Boolean!
    createdAt: String!
  }

  type AlertConnection {
    edges: [AlertEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  type AlertEdge {
    node: AlertHistory!
    cursor: String!
  }

  type AlertRule {
    id: Int!
    tenantId: Int!
    name: String!
    type: String!
    threshold: Float!
    evaluationPeriodSeconds: Int!
    notificationChannel: String!
    notificationAddress: String!
    status: String!
    createdAt: String!
  }

  type AlertHistory {
    id: Int!
    ruleId: Int!
    tenantId: Int!
    triggeredAt: String!
    triggerValue: Float!
    message: String!
    acknowledged: Boolean!
    acknowledgedBy: Int
    acknowledgedAt: String
  }

  type CalendarEvent {
    id: Int!
    tenantId: Int!
    type: String!
    startDate: String!
    endDate: String
    startTime: String
    endTime: String
    reason: String
    createdAt: String!
  }

  type Tenant {
    id: Int!
    name: String!
    contactEmail: String
    status: String!
    quota: TenantQuota
    createdAt: String!
  }

  type TenantQuota {
    id: Int!
    tenantId: Int!
    maxTasks: Int!
    maxParallelExecutions: Int!
    maxMonthlyExecutions: Int!
    currentTasks: Int!
    currentParallelExecutions: Int!
    monthlyExecutions: Int!
  }

  type PageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  scalar JSON

  input CreateTaskInput {
    name: String!
    type: String!
    cronExpression: String
    intervalSeconds: Int
    delaySeconds: Int
    handlerKey: String!
    params: JSON
    timeoutSeconds: Int = 300
    retryCount: Int = 3
    tags: JSON
    missedScheduleStrategy: String = "compensate"
  }

  input UpdateTaskInput {
    name: String
    cronExpression: String
    intervalSeconds: Int
    params: JSON
    timeoutSeconds: Int
    retryCount: Int
    status: String
    tags: JSON
  }

  input CreateWorkflowInput {
    name: String!
    description: String
  }

  input WorkflowNodeInput {
    name: String!
    taskId: Int
    positionX: Int!
    positionY: Int!
  }

  input WorkflowEdgeInput {
    sourceNodeId: Int!
    targetNodeId: Int!
    conditionExpression: String
  }

  input CreateTenantInput {
    name: String!
    contactEmail: String
  }

  input TenantQuotaInput {
    maxTasks: Int!
    maxParallelExecutions: Int!
    maxMonthlyExecutions: Int!
  }

  input CreateAlertRuleInput {
    name: String!
    type: String!
    threshold: Float!
    evaluationPeriodSeconds: Int = 300
    notificationChannel: String!
    notificationAddress: String!
  }

  input BlackoutPeriodInput {
    type: String!
    startDate: String!
    endDate: String
    startTime: String!
    endTime: String!
    reason: String
  }

  input RegisterWorkerInput {
    tenantId: Int!
    name: String!
    hostname: String!
    ipAddress: String!
    port: Int!
    maxParallel: Int!
  }
`);
