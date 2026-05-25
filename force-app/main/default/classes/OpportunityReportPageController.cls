public with sharing class OpportunityReportPageController {

    @AuraEnabled(cacheable=false)
    public static List<Opportunity> getOpportunitiesServer(Map<String, String> params) {
        String budgetYear = params.get('budgetYear');
        
        // 12. Selected Size__c field to expose it inside the datatable component
        String selectClause = 'SELECT Id, Name, FiscalYear, Amount, StageName, Description, CloseDate, Size__c ';
        String fromClause = ' FROM Opportunity';
        String whereClause = ' WHERE Id != NULL ';
        String orderClause = ' ORDER BY Name ';
        
        // Dynamic evaluation of the Fiscal Year filtering parameter
        if (budgetYear != null && !String.isEmpty(budgetYear) && budgetYear != 'all') {
            whereClause += ' AND FiscalYear = ' + Integer.valueOf(budgetYear) + ' ';
        }
        
        // Execute and return safe database query results
        return Database.query(selectClause + fromClause + whereClause + orderClause);
    }
}