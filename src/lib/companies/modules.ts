/** Explicit read contract. Never use select=* on legacy staff or financial tables. */
export const companyModules = {
  "leads": {
    "title": "Lead Center",
    "table": "leads",
    "select": "id,name,mobile,city,assigned_to,status,source,trade,next_followup_date,target_country,created_at",
    "search": [
      "name",
      "mobile"
    ],
    "columns": {
      "id": "Lead ID",
      "name": "Customer",
      "mobile": "Phone",
      "assigned_to": "Assigned staff",
      "status": "Status",
      "source": "Source",
      "trade": "Trade",
      "next_followup_date": "Next follow-up"
    }
  },
  "followups": {
    "title": "Follow-ups",
    "table": "leads",
    "select": "id,name,mobile,assigned_to,status,next_followup_date",
    "search": [
      "name",
      "mobile"
    ],
    "columns": {
      "id": "Lead ID",
      "name": "Customer",
      "mobile": "Phone",
      "assigned_to": "Assigned staff",
      "status": "Status",
      "next_followup_date": "Next follow-up"
    }
  },
  "passports": {
    "title": "Passports",
    "table": "passport_list",
    "select": "id,name,passport_no,staff,status,target_country,created_at",
    "search": [
      "name",
      "passport_no"
    ],
    "columns": {
      "id": "ID",
      "name": "Applicant",
      "passport_no": "Passport",
      "staff": "Assigned staff",
      "status": "Status",
      "target_country": "Country"
    }
  },
  "workflow": {
    "title": "Workflow",
    "table": "passport_list",
    "select": "id,name,passport_no,staff,medical_status,takamol_status,police_status,visa_status,bmet_status,ticket_status,flight_date",
    "search": [
      "name",
      "passport_no"
    ],
    "columns": {
      "passport_no": "Passport",
      "name": "Applicant",
      "medical_status": "Medical",
      "takamol_status": "Takamol",
      "police_status": "Police clearance",
      "visa_status": "Visa",
      "bmet_status": "BMET",
      "ticket_status": "Ticket",
      "flight_date": "Flight"
    }
  },
  "staff": {
    "title": "Staff directory",
    "table": "staff_list",
    "select": "id,name,username,phone,department,role,on_ad",
    "search": [
      "name",
      "username"
    ],
    "columns": {
      "id": "ID",
      "name": "Name",
      "username": "Username",
      "phone": "Phone",
      "department": "Department"
    }
  },
  "receipts": {
    "title": "Money receipts",
    "table": "money_receipts",
    "select": "id,voucher_no,date,passport_name,passport_no,method,purpose,gross_amount,charge_amount,amount,status",
    "search": [
      "voucher_no",
      "passport_name",
      "passport_no"
    ],
    "columns": {
      "voucher_no": "Receipt",
      "date": "Date",
      "passport_name": "Applicant",
      "passport_no": "Passport",
      "method": "Method",
      "amount": "Amount (BDT)",
      "status": "Status"
    }
  },
  "expenses": {
    "title": "Office expenses",
    "table": "office_expenses",
    "select": "id,expense_date,amount,note,added_by",
    "search": [
      "note"
    ],
    "columns": {
      "id": "ID",
      "expense_date": "Date",
      "amount": "Amount (BDT)",
      "note": "Description",
      "added_by": "Added by"
    }
  },
  "costs": {
    "title": "Passport costs",
    "table": "passport_costs",
    "select": "id,passport_id,work_visa_cost,visa_processing_cost,ticket_cost,staff_commission,total_cost,gross_profit,is_locked",
    "search": [],
    "columns": {
      "passport_id": "Passport ID",
      "work_visa_cost": "Visa cost",
      "visa_processing_cost": "Processing",
      "ticket_cost": "Ticket cost",
      "staff_commission": "Commission",
      "total_cost": "Total cost",
      "gross_profit": "Gross profit",
      "is_locked": "Locked"
    }
  },
  "commissions": {
    "title": "Staff commissions",
    "table": "staff_commissions",
    "select": "id,staff_name,passport_id,amount,status,is_paid_to_staff,created_at",
    "search": [
      "staff_name"
    ],
    "columns": {
      "staff_name": "Staff",
      "passport_id": "Passport ID",
      "amount": "Amount (BDT)",
      "status": "Status",
      "is_paid_to_staff": "Paid"
    }
  },
  "transactions": {
    "title": "Staff transactions",
    "table": "staff_transactions",
    "select": "id,staff_name,type,amount,note,date",
    "search": [
      "staff_name"
    ],
    "columns": {
      "staff_name": "Staff",
      "type": "Type",
      "amount": "Amount (BDT)",
      "note": "Description",
      "date": "Date"
    }
  },
  "settlements": {
    "title": "Settlements",
    "table": "daily_settlements",
    "select": "id,settlement_date,status,created_at",
    "search": [],
    "columns": {
      "id": "ID",
      "settlement_date": "Date",
      "status": "Status"
    }
  },
  "rider": {
    "title": "Rider tasks",
    "table": "rider_tasks",
    "select": "id,staff_name,task_type,description,amount,status,payment_method,created_at",
    "search": [
      "staff_name",
      "description"
    ],
    "columns": {
      "id": "ID",
      "staff_name": "Staff",
      "task_type": "Task",
      "description": "Description",
      "amount": "Amount (BDT)",
      "status": "Status"
    }
  },
  "categories": {
    "title": "Work categories",
    "table": "work_categories",
    "select": "id,trade,rate,type,destination",
    "search": [
      "trade",
      "destination"
    ],
    "columns": {
      "trade": "Trade",
      "rate": "Rate",
      "type": "Type",
      "destination": "Destination"
    }
  }
} as const;
export type CompanyModule = keyof typeof companyModules;
export function isCompanyModule(value:unknown):value is CompanyModule {return typeof value==='string' && Object.hasOwn(companyModules,value);}
export type CompanyRows={company:import('./catalog').IsolatedCompanyId;module:CompanyModule;total:number;page:number;pageSize:number;rows:Record<string,string|number|boolean|null>[]};
