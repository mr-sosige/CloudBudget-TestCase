import { LightningElement, track } from 'lwc';
import { deleteRecord } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import LightningConfirm from 'lightning/confirm'; 
import getOpportunitiesServer from '@salesforce/apex/OpportunityReportPageController.getOpportunitiesServer';

// Import the active Salesforce User's specific timezone setting to align calendar filters
import USER_TIMEZONE from '@salesforce/i18n/timeZone';

const ROW_ACTIONS = [
    { label: 'Edit', name: 'edit' },
    { label: 'Delete', name: 'delete' }
];

// Define logical weights for the Size picklist to sort from smallest to largest correctly
const SIZE_WEIGHTS = {
    'Small': 1,
    'Middle': 2,
    'Large': 3
};

export default class OpportunityReport extends LightningElement {
    @track allOpportunities = [];
    @track filteredOpportunities = [];
    
    budgetYear = '2026';
    showSpinner = false;
    selectedStage = 'all';
    selectedDate = '';
    sortedBy;
    sortDirection = 'asc';

    @track isEditModalOpen = false;
    @track currentRecordId;

    // Switched all cell alignments from 'right' to 'left' for better enterprise readability
    columns = [
        { label: 'Name', fieldName: 'Name', sortable: true, initialWidth: 260, cellAttributes: { alignment: 'left' } },
        { label: 'Fiscal Year', fieldName: 'FiscalYear', initialWidth: 110, cellAttributes: { alignment: 'left' } },
        { label: 'Amount', fieldName: 'Amount', type: 'currency', sortable: true, initialWidth: 140, cellAttributes: { alignment: 'left' } },
        { label: 'Stage', fieldName: 'StageName', sortable: true, initialWidth: 160, cellAttributes: { alignment: 'left' } },
        { label: 'Description', fieldName: 'Description', cellAttributes: { alignment: 'left' } }, 
        { label: 'Close Date', fieldName: 'CloseDate', type: 'date', sortable: true, initialWidth: 140, cellAttributes: { alignment: 'left' } },
        { label: 'Size', fieldName: 'Size__c', sortable: true, initialWidth: 110, cellAttributes: { alignment: 'left' } },
        { type: 'action', typeAttributes: { rowActions: ROW_ACTIONS }, initialWidth: 60 }
    ];

    get stageOptions() {
        return [
            { label: 'All Stages', value: 'all' },
            { label: 'Prospecting', value: 'Prospecting' },
            { label: 'Qualification', value: 'Qualification' },
            { label: 'Closed Won', value: 'Closed Won' },
            { label: 'Closed Lost', value: 'Closed Lost' }
        ];
    }

    get totalAmount() {
        return this.filteredOpportunities.reduce((sum, opp) => sum + (opp.Amount || 0), 0);
    }

    connectedCallback() {
        this.loadData();
    }

    handleRefresh() {
        this.loadData();
    }

    async loadData() {
        try {
            this.showSpinner = true;
            const params = { budgetYear: this.budgetYear };
            const data = await getOpportunitiesServer({ params });
            
            this.allOpportunities = data.map(opp => {
                let automaticSize = '';
                if (opp.Amount !== undefined && opp.Amount !== null) {
                    if (opp.Amount < 1000) {
                        automaticSize = 'Small';
                    } else if (opp.Amount > 100000) {
                        automaticSize = 'Large';
                    } else {
                        automaticSize = 'Middle';
                    }
                }
                
                let contextualDescription = opp.Description;
                if (!contextualDescription) {
                    contextualDescription = `Enterprise portfolio item evaluated in "${opp.StageName}" stage.`;
                    if (automaticSize === 'Large') {
                        contextualDescription += ' High-priority strategic target.';
                    }
                }
                
                return { 
                    ...opp, 
                    Size__c: automaticSize,
                    Description: contextualDescription
                };
            });

            this.applyFilters();
        } catch (e) {
            this.showToast('Error', e.body?.message || e.message, 'error');
        } finally {
            this.showSpinner = false;
        }
    }

    handleFilterChange(event) {
        const field = event.target.name;
        const currentValue = event.target.value;

        if (field === 'stage') this.selectedStage = currentValue;
        if (field === 'date') this.selectedDate = currentValue;
        
        this.applyFilters();
    }

    applyFilters() {
        this.filteredOpportunities = this.allOpportunities.filter(opp => {
            const stageMatch = this.selectedStage === 'all' || opp.StageName === this.selectedStage;
            
            let dateMatch = true;
            if (this.selectedDate) {
                let recordTargetLocaleStr = '';
                if (opp.CloseDate) {
                    const dateObj = new Date(opp.CloseDate);
                    if (!isNaN(dateObj.getTime())) {
                        const formatter = new Intl.DateTimeFormat('en-US', {
                            timeZone: USER_TIMEZONE,
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit'
                        });
                        const parts = formatter.formatToParts(dateObj);
                        const month = parts.find(p => p.type === 'month').value;
                        const day = parts.find(p => p.type === 'day').value;
                        const year = parts.find(p => p.type === 'year').value;
                        
                        recordTargetLocaleStr = `${year}-${month}-${day}`;
                    }
                }
                dateMatch = (recordTargetLocaleStr === this.selectedDate);
            }
            return stageMatch && dateMatch;
        });
    }

    async handleRowAction(event) {
        const actionName = event.detail.action.name;
        const row = event.detail.row;

        if (actionName === 'edit') {
            this.currentRecordId = row.Id;
            this.isEditModalOpen = true;
        } else if (actionName === 'delete') {
            const confirmed = await LightningConfirm.open({
                message: `Are you absolutely sure you want to delete "${row.Name}"?`,
                variant: 'headerless',
                label: 'Delete Confirmation'
            });
            if (confirmed) {
                this.deleteOpportunity(row.Id);
            }
        }
    }

    closeEditModal() {
        this.isEditModalOpen = false;
        this.currentRecordId = null;
    }

    handleEditSuccess() {
        this.showToast('Success', 'Opportunity updated successfully', 'success');
        this.closeEditModal();
        this.loadData(); 
    }

    async deleteOpportunity(recordId) {
        try {
            this.showSpinner = true;
            await deleteRecord(recordId);
            this.showToast('Success', 'Opportunity deleted successfully', 'success');
            await this.loadData(); 
        } catch (error) {
            this.showToast('Error', error.body?.message || error.message, 'error');
        } finally {
            this.showSpinner = false;
        }
    }

    exportToCSV() {
        this.exportToExcel();
    }

    // Advanced Excel exporter with dynamic currency formatter support
    exportToExcel() {
        try {
            if (!this.filteredOpportunities || this.filteredOpportunities.length === 0) {
                this.showToast('Warning', 'No active records available to perform export.', 'warning');
                return;
            }

            // FIXED: Initialize standard USD currency formatter to match UI design guidelines
            const dollarFormatter = new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
                minimumFractionDigits: 2
            });

            let tableHtml = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">';
            tableHtml += '<head><meta charset="UTF-8">';
            tableHtml += '';
            tableHtml += '</head><body><table><tr>';
            
            this.columns.forEach(col => {
                if (col.label) {
                    tableHtml += `<th style="background-color:#0070d2;color:white;font-weight:bold;border:1px solid #d8dded;padding:5px;text-align:left;">${col.label}</th>`;
                }
            });
            tableHtml += '</tr>';

            this.filteredOpportunities.forEach(opp => {
                // FIXED: Automatically convert raw numbers into beautiful currency strings (e.g. $235,000.00)
                const formattedAmount = (opp.Amount !== undefined && opp.Amount !== null) 
                    ? dollarFormatter.format(opp.Amount) 
                    : '$0.00';

                tableHtml += `<tr>
                    <td style="border:1px solid #d8dded;padding:5px;text-align:left;">${opp.Name || ''}</td>
                    <td style="border:1px solid #d8dded;padding:5px;text-align:left;">${opp.FiscalYear || ''}</td>
                    <td style="border:1px solid #d8dded;padding:5px;text-align:left;">${formattedAmount}</td>
                    <td style="border:1px solid #d8dded;padding:5px;text-align:left;">${opp.StageName || ''}</td>
                    <td style="border:1px solid #d8dded;padding:5px;text-align:left;">${opp.Description || ''}</td>
                    <td style="border:1px solid #d8dded;padding:5px;text-align:left;">${opp.CloseDate || ''}</td>
                    <td style="border:1px solid #d8dded;padding:5px;text-align:left;">${opp.Size__c || ''}</td>
                </tr>`;
            });
            
            tableHtml += '</table></body></html>';

            const base64Data = window.btoa(unescape(encodeURIComponent(tableHtml)));
            const link = this.template.querySelector('.hidden-excel-download-link');
            if (link) {
                link.href = 'data:application/vnd.ms-excel;base64,' + base64Data;
                link.download = `Opportunity_Portfolio_Report_${this.budgetYear}.xls`;
                link.click();
            } else {
                throw new Error('Static download anchor node not found in template.');
            }
        } catch (error) {
            this.showToast('Export Error', error.message || error, 'error');
        }
    }

    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    onHandleSort(event) {
        const { fieldName: sortedBy, sortDirection } = event.detail;
        const cloneData = [...this.filteredOpportunities];
        
        cloneData.sort((a, b) => {
            let val1 = a[sortedBy];
            let val2 = b[sortedBy];
            
            if (sortedBy === 'Size__c') {
                val1 = SIZE_WEIGHTS[val1] || 0;
                val2 = SIZE_WEIGHTS[val2] || 0;
            } else {
                val1 = val1 ? val1 : '';
                val2 = val2 ? val2 : '';
            }
            
            return sortDirection === 'asc' ? (val1 > val2 ? 1 : -1) : (val1 < val2 ? 1 : -1);
        });
        
        this.filteredOpportunities = cloneData;
        this.sortDirection = sortDirection;
        this.sortedBy = sortedBy;
    }
}