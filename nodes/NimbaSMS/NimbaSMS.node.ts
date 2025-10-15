import {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	NodeOperationError,
	IDataObject,
	NodeConnectionType,
	ILoadOptionsFunctions,
	INodePropertyOptions,
} from 'n8n-workflow';

import {
	nimbaSmsApiRequest,
	nimbaSmsApiRequestAllItems,
	validatePhoneNumber,
	formatPhoneNumber,
	validateMessage,
} from './GenericFunctions';


import { contactOperations, contactFields } from './descriptions/ContactDescription';
import { groupOperations, groupFields } from './descriptions/GroupDescription';
import { smsOperations, smsFields } from './descriptions/SmsDescription';
import { accountOperations, accountFields } from './descriptions/AccountDescription';
import { purchaseOperations, purchaseFields } from './descriptions/PurchaseDescription';

export class NimbaSMS implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Nimba SMS',
		name: 'nimbaSMS',
		icon: 'file:icons/nimbasms.svg',
		group: ['communication'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Send SMS, manage campaigns, and track delivery reports using the Nimba SMS API with ease.',
		defaults: {
			name: 'Nimba SMS',
		},
		inputs: [NodeConnectionType.Main],
		outputs: [NodeConnectionType.Main],
		credentials: [
			{
				name: 'nimbaSmsApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Message',
						value: 'message',
						description: 'Send and manage SMS',
					},
					{
						name: 'Contact',
						value: 'contact',
						description: 'Manage contacts',
					},
					{
						name: 'Group',
						value: 'group',
						description: 'Manage contact groups',
					},
					{
						name: 'Account',
						value: 'account',
						description: 'Account information and billing',
					},
					{
						name: 'Purchase',
						value: 'purchase',
						description: 'View purchase history and invoices',
					},
					{
						name: 'Sender Name',
						value: 'senderName',
						description: 'Manage sender names',
					},
				],
				default: 'message',
			},
			...smsOperations,
			...smsFields,
			...contactOperations,
			...contactFields,
			...groupOperations,
			...groupFields,
			...accountOperations,
			...accountFields,
			...purchaseOperations,
			...purchaseFields,
		],
	};

	methods = {
		loadOptions: {
			async getSenderNames(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const returnData: INodePropertyOptions[] = [];

				try {
					const response = await nimbaSmsApiRequest.call(this, 'GET', 'sendernames');

					if (response.results && Array.isArray(response.results)) {
						for (const senderName of response.results) {
							if (senderName.status === 'accepted') {
								returnData.push({
									name: senderName.name,
									value: senderName.name,
								});
							}
						}
					}
				} catch (error) {
					// Return empty array on error to prevent blocking the UI
					return [];
				}

				return returnData;
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const length = items.length;
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < length; i++) {
			try {
				if (resource === 'message') {
					if (operation === 'send') {
						const senderName = this.getNodeParameter('senderName', i) as string;
						const contactsData = this.getNodeParameter('contact', i) as IDataObject;
						const message = this.getNodeParameter('message', i) as string;
						const contactList: string[] = [];
						if (contactsData.contact && Array.isArray(contactsData.contact)) {
							for (const contact of contactsData.contact as IDataObject[]) {
								if (contact.phoneNumber && typeof contact.phoneNumber === 'string') {
									contactList.push(contact.phoneNumber.trim());
								}
							}
						}

						if (contactList.length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								`No valid contacts provided. Please provide at least one phone number.`,
								{ itemIndex: i },
							);
						}

						if (contactList.length > 50) {
							throw new NodeOperationError(
								this.getNode(),
								`Too many contacts. Maximum 50 contacts allowed.`,
								{ itemIndex: i },
							);
						}
						const formattedContacts = contactList.map((contact) => {
							if (!validatePhoneNumber(contact)) {
								throw new NodeOperationError(
									this.getNode(),
									`Invalid phone number "${contact}". Please provide a valid phone number.`,
									{ itemIndex: i },
								);
							}
							return formatPhoneNumber(contact);
						});

						if (!validateMessage(message)) {
							throw new NodeOperationError(
								this.getNode(),
								`Message too long. Maximum 665 characters allowed.`,
								{ itemIndex: i },
							);
						}

						const body: IDataObject = {
							sender_name: senderName,
							to: formattedContacts,
							message,
						};

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'messages', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'verification') {
						const senderName = this.getNodeParameter('senderNameVerification', i) as string;
						const to = this.getNodeParameter('to', i) as string;
						const message = this.getNodeParameter('message', i) as string;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
						if (!validatePhoneNumber(to)) {
							throw new NodeOperationError(
								this.getNode(),
								`Invalid phone number "${to}". Please provide a valid phone number.`,
								{ itemIndex: i },
							);
						}
						if (!message.includes('<1234>')) {
							throw new NodeOperationError(
								this.getNode(),
								`Message must contain <1234> placeholder for OTP code.`,
								{ itemIndex: i },
							);
						}
						if (message.length > 153) {
							throw new NodeOperationError(
								this.getNode(),
								`Message too long. Maximum 153 characters allowed for OTP verification.`,
								{ itemIndex: i },
							);
						}

						const body: IDataObject = {
							to: formatPhoneNumber(to),
							message,
							sender_name: senderName,
						};
						if (additionalFields.expiry_time) {
							body.expiry_time = additionalFields.expiry_time;
						}
						if (additionalFields.attempts) {
							body.attempts = additionalFields.attempts;
						}
						if (additionalFields.code_length) {
							body.code_length = additionalFields.code_length;
						}

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'verifications', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						const qs: IDataObject = {};

						if (additionalFields.search) {
							qs.search = additionalFields.search;
						}
						if (additionalFields.status) {
							qs.status = additionalFields.status;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'messages',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (additionalFields.offset) {
								qs.offset = additionalFields.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'messages', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					} else if (operation === 'get') {
						const smsId = this.getNodeParameter('smsId', i) as string;
						const responseData = await nimbaSmsApiRequest.call(this, 'GET', `messages/${smsId}`);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					}
				} else if (resource === 'contact') {
					if (operation === 'create') {
						const numero = this.getNodeParameter('numero', i) as string;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						if (!validatePhoneNumber(numero)) {
							throw new NodeOperationError(
								this.getNode(),
								`Invalid phone number "${numero}". Please provide a valid phone number.`,
								{ itemIndex: i },
							);
						}

						const body: IDataObject = {
							numero: formatPhoneNumber(numero),
						};

						if (additionalFields.name) {
							body.name = additionalFields.name;
						}
						if (additionalFields.groups) {
							const groups = (additionalFields.groups as string)
								.split(',')
								.map((group) => group.trim());
							body.groups = groups;
						}

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'contacts', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const filters = this.getNodeParameter('filters', i) as IDataObject;

						const qs: IDataObject = {};

						if (filters.search) {
							qs.search = filters.search;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'contacts',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (filters.offset) {
								qs.offset = filters.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'contacts', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				} else if (resource === 'group') {
					if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const filters = this.getNodeParameter('filters', i) as IDataObject;

						const qs: IDataObject = {};

						if (filters.search) {
							qs.search = filters.search;
						}
						if (filters.ordering) {
							qs.ordering = filters.ordering;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'groups',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (filters.offset) {
								qs.offset = filters.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'groups', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				} else if (resource === 'account') {
					if (operation === 'getBalance') {
						const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'accounts');
						returnData.push({ json: responseData, pairedItem: { item: i } });
					}
				} else if (resource === 'purchase') {
					if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						const qs: IDataObject = {};

						if (additionalFields.payment_type) {
							qs.payment_type = additionalFields.payment_type;
						}
						if (additionalFields.start_date) {
							qs.start_date = additionalFields.start_date;
						}
						if (additionalFields.end_date) {
							qs.end_date = additionalFields.end_date;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'purchases',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (additionalFields.offset) {
								qs.offset = additionalFields.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'purchases', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				} else if (resource === 'senderName') {
					if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						const qs: IDataObject = {};

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'sendernames',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (additionalFields.offset) {
								qs.offset = additionalFields.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(
								this,
								'GET',
								'sendernames',
								{},
								qs,
							);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
