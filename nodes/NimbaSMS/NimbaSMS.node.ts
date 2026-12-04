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
	validateEmail,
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
			'Send SMS, WhatsApp and email messages, manage contacts, and track delivery reports using the Nimba SMS API with ease.',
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
						description: 'Send and manage SMS, WhatsApp and email messages',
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
						const channel = (this.getNodeParameter('channel', i) as string) || 'sms';
						const body: IDataObject = {};

						if (channel === 'email') {
							const emailSenderName = this.getNodeParameter('emailSenderName', i) as string;
							const emailTo = this.getNodeParameter('emailTo', i) as string;
							const emailSubject = this.getNodeParameter('emailSubject', i) as string;
							const emailMessage = this.getNodeParameter('emailMessage', i) as string;
							const emailHtml = this.getNodeParameter('emailHtml', i) as string;
							const emailReplyTo = this.getNodeParameter('emailReplyTo', i) as string;
							const emailAttachments = this.getNodeParameter(
								'emailAttachments',
								i,
							) as IDataObject[];

							const recipients = emailTo
								.split(',')
								.map((recipient) => recipient.trim())
								.filter((recipient) => recipient !== '');
							if (recipients.length === 0) {
								throw new NodeOperationError(
									this.getNode(),
									'No valid recipients provided. Please provide at least one email address.',
									{ itemIndex: i },
								);
							}
							for (const recipient of recipients) {
								if (!validateEmail(recipient)) {
									throw new NodeOperationError(
										this.getNode(),
										`Invalid email address "${recipient}".`,
										{ itemIndex: i },
									);
								}
							}

							const replyTo = emailReplyTo
								.split(',')
								.map((recipient) => recipient.trim())
								.filter((recipient) => recipient !== '');
							for (const recipient of replyTo) {
								if (!validateEmail(recipient)) {
									throw new NodeOperationError(
										this.getNode(),
										`Invalid reply-to email address "${recipient}".`,
										{ itemIndex: i },
									);
								}
							}

							body.to = recipients;
							body.sender_name = emailSenderName;
							body.channel = 'email';
							body.subject = emailSubject;
							if (emailMessage) {
								body.message = emailMessage;
							}
							if (emailHtml) {
								body.html = emailHtml;
							}
							if (replyTo.length > 0) {
								body.reply_to = replyTo;
							}
							if (Array.isArray(emailAttachments) && emailAttachments.length > 0) {
								body.attachments = emailAttachments;
							}
						} else {
							const senderName = this.getNodeParameter('senderName', i) as string;
							const contactsData = this.getNodeParameter('contact', i) as IDataObject;
							const message = this.getNodeParameter('message', i, '') as string;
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

							body.to = formattedContacts;
							body.sender_name = senderName;

							if (channel === 'whatsapp') {
								const templateName = this.getNodeParameter(
									'whatsappTemplateName',
									i,
								) as string;
								const templateVariables = this.getNodeParameter(
									'whatsappTemplateVariables',
									i,
									{},
								) as IDataObject;

								if (!templateName) {
									throw new NodeOperationError(
										this.getNode(),
										'Template Name is required to send a WhatsApp message.',
										{ itemIndex: i },
									);
								}

								body.channel = 'whatsapp';
								body.template_name = templateName;
								if (templateVariables && Object.keys(templateVariables).length > 0) {
									body.template_variables = templateVariables;
								}
								if (message) {
									body.message = message;
								}
							} else {
								if (!message) {
									throw new NodeOperationError(
										this.getNode(),
										'Message is required to send an SMS.',
										{ itemIndex: i },
									);
								}
								if (!validateMessage(message)) {
									throw new NodeOperationError(
										this.getNode(),
										`Message too long. Maximum 665 characters allowed.`,
										{ itemIndex: i },
									);
								}
								body.message = message;
							}
						}

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'messages', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'verification') {
						const channels =
							(this.getNodeParameter('channels', i) as string[]) || ['sms'];
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
						const usesPhone = channels.includes('sms') || channels.includes('whatsapp');
						const usesEmail = channels.includes('email');

						if (channels.length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Please select at least one verification channel.',
								{ itemIndex: i },
							);
						}

						const body: IDataObject = { channels };

						if (usesPhone) {
							const senderName = this.getNodeParameter('senderNameVerification', i) as string;
							const to = this.getNodeParameter('to', i) as string;
							const message = this.getNodeParameter('message', i, '') as string;

							if (!validatePhoneNumber(to)) {
								throw new NodeOperationError(
									this.getNode(),
									`Invalid phone number "${to}". Please provide a valid phone number.`,
									{ itemIndex: i },
								);
							}
							if (message) {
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
								body.message = message;
							}

							body.to = formatPhoneNumber(to);
							body.sender_name = senderName;
						}

						if (usesEmail) {
							const email = this.getNodeParameter('email', i) as string;
							const emailSenderName = this.getNodeParameter(
								'emailSenderNameVerification',
								i,
							) as string;
							const emailSubject = this.getNodeParameter(
								'emailSubjectVerification',
								i,
							) as string;

							if (!validateEmail(email)) {
								throw new NodeOperationError(
									this.getNode(),
									`Invalid email address "${email}".`,
									{ itemIndex: i },
								);
							}

							body.email = email;
							body.email_sender_name = emailSenderName;
							body.email_subject = emailSubject;
						}

						if (!body.message) {
							body.message = 'Code de vérification : <1234>';
						}
						if (additionalFields.expiry_time) {
							body.expiry_time = additionalFields.expiry_time;
						}
						if (additionalFields.attempts) {
							body.attempts = additionalFields.attempts;
						}
						if (additionalFields.code_length) {
							body.code_length = additionalFields.code_length;
						}
						if (additionalFields.language) {
							body.language = additionalFields.language;
						}
						if (additionalFields.whatsapp_sender_name) {
							body.whatsapp_sender_name = additionalFields.whatsapp_sender_name;
						}
						if (additionalFields.email_template_name) {
							body.email_template_name = additionalFields.email_template_name;
						}

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'verifications', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'verify') {
						const verificationId = this.getNodeParameter('verificationId', i) as string;
						const code = this.getNodeParameter('code', i) as string;

						if (!verificationId || !code) {
							throw new NodeOperationError(
								this.getNode(),
								'Both Verification ID and Code are required to verify a code.',
								{ itemIndex: i },
							);
						}

						const responseData = await nimbaSmsApiRequest.call(
							this,
							'PATCH',
							`verifications/${verificationId}`,
							{ code },
						);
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
